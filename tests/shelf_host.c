/* PC test of src/module/shelf.c and src/module/loader.c (tests/shelf_host.py): a fake external flash that behaves like
 * NOR, and memory at the radio's address for the modules area. An update keeps the app's data and never removes the old
 * app when there is no room; second heads left by a power cut go; a stale copy does not hide an app written over it. */
#include <stdio.h>
#include <string.h>
#include <sys/mman.h>
#include "app/app.h"
#include "driver/extflash.h"
#include "driver/flash.h"
#include "module/abi.h"
#include "module/loader.h"
#include "module/shelf.h"
#include "patch/patch.h"

static uint8_t ext[0x200000];
static unsigned bad;

void EXTFLASH_Read(uint32_t a, uint8_t *b, uint32_t n) { memcpy(b, ext + a, n); }
uint32_t EXTFLASH_ReadId(void) { return EXTFLASH_ID; }
static int ops = -1;                      /* erases and programs until the power goes; -1: it stays */
static bool dead(void) { return ops >= 0 && ops-- == 0 ? (ops = 0, true) : false; }
int EXTFLASH_Erase4K(uint32_t a)
{
	if (dead())
		return -1;
	memset(ext + a, 0xFF, 0x1000);
	return 0;
}
int EXTFLASH_Program(uint32_t a, const uint8_t *b, uint32_t n)
{
	if (dead())
		return -1;
	for (uint32_t i = 0; i < n; i++) {
		ext[a + i] &= b[i];
		if (ext[a + i] != b[i]) {
			bad++;
			return -1;
		}
	}
	return 0;
}
uint32_t FLASH_Read(uint32_t a, uint8_t *b, uint32_t n) { (void)a; memset(b, 0xFF, n); return FLASH_OK; }
uint32_t FLASH_Erase4K(uint32_t a) { (void)a; return FLASH_OK; }
uint32_t FLASH_Program(uint32_t a, const uint8_t *b, uint32_t n) { (void)a; (void)b; (void)n; return FLASH_OK; }
uint32_t FLASH_Unprotect(void) { return 0; }
void FLASH_DropCache(uint32_t at, uint32_t len) { (void)at; (void)len; }
uint32_t PATCH_Crc32(uint32_t c, const uint8_t *p, uint32_t n)
{
	c = ~c;
	while (n--) {
		c ^= *p++;
		for (int k = 0; k < 8; k++)
			c = c >> 1 ^ (0xEDB88320u & (0u - (c & 1u)));
	}
	return ~c;
}
void PATCH_Crypt(uint32_t a, uint8_t *p, uint32_t n) { (void)a; (void)p; (void)n; }
int PATCH_MapWrong(const PATCH_Port *p) { (void)p; return 0; }
void SYSTEM_WatchdogClear(void) {}
void APP_BackgroundEnd(void) {}
void APP_Evicted(const AppDef_t *d) { (void)d; }
const AppDef_t *APP_BackgroundDef(void) { return 0; }

static int fails;
#define CHECK(c, what) do { if (c) printf("ok    %s\n", what); else { printf("FAIL  %s\n", what); fails++; } } while (0)

static uint8_t img[0x20000] __attribute__((aligned(4)));

/* a module for the run slot (or the big one), size bytes */
static uint32_t make(uint8_t id, const char *name, uint32_t size, uint8_t fill)
{
	uint32_t r = size > MAP_RUN_LEN ? MAP_BIG : MAP_RUN;
	ModHead_t *h = (ModHead_t *)(void *)img;
	uint32_t def = 0x100, at = 0x140, p = r + at;

	memset(img, fill, size);
	memset(h, 0, sizeof *h);
	h->magic = MOD_MAGIC;
	h->layout = MAP_LAYOUT;
	h->size = size;
	h->id = id;
	h->flags = MOD_F_RUN | MOD_F_SHARED;
	h->def = r + def;
	h->data_start = h->data_end = h->bss_end = MOD_RAM;
	h->data_load = r;
	memcpy(img + def, &p, 4);
	memset(img + def + 4, 0, MOD_DEF_LEN - 4);
	strcpy((char *)img + at, name);
	return PATCH_Crc32(0, img, size);
}

static const char *put(uint8_t id, const char *name, uint32_t size, uint8_t fill)
{
	uint32_t crc = make(id, name, size, fill);

	return SHELF_Put(img, size, crc);
}

static const ShelfApp_t *find(uint8_t id)
{
	for (int i = 0; SHELF_App(i); i++)
		if (SHELF_App(i)->id == id)
			return SHELF_App(i);
	return 0;
}

static uint8_t *data_of(uint8_t id)       /* the app's two data sectors */
{
	const ShelfApp_t *a = find(id);

	return ext + EXTFLASH_APPS_LO + (a->sector + a->sectors - SHELF_DATA) * MAP_SECTOR;
}

static void fill_data(uint8_t id, uint8_t v) { memset(data_of(id), v, 0x1000); memset(data_of(id) + 0x1000, v + 1, 0x1000); }
static bool has_data(uint8_t id, uint8_t v)
{
	uint8_t *d = data_of(id);

	for (unsigned i = 0; i < 0x1000u; i++)
		if (d[i] != v || d[0x1000u + i] != (uint8_t)(v + 1))
			return false;
	return true;
}

static void fresh(void)
{
	memset(ext, 0xFF, sizeof ext);
	SHELF_Init();
}

static void shelf(void)
{
	char name[13];

	fresh();
	CHECK(!put(30, "ONE", 0x800, 0x11), "installed");
	fill_data(30, 0x40);
	CHECK(!put(30, "ONE", 0x800, 0x22) && has_data(30, 0x40), "an update keeps the data");
	CHECK(!put(30, "ONE", 0x1800, 0x23) && has_data(30, 0x40), "a bigger update keeps the data");
	CHECK(!put(30, "OTHER", 0x800, 0x24) && !has_data(30, 0x40) && data_of(30)[0] == 0xFF,
	      "another app with the same number gets no data");

	/* the shelf full but for one free sector: no run of free sectors beside the app */
	fresh();
	CHECK(!put(30, "ONE", 0x800, 0x11), "one of three sectors");
	for (int i = 0; i < 62; i++) {       /* 62 of four sectors, 3 + 248 = 251 of 255 */
		snprintf(name, sizeof name, "A%d", i);
		if (put((uint8_t)(31 + i), name, 0x1800, 0x33))
			fails++;
	}
	CHECK(!put(100, "LAST", 0x800, 0x44) && SHELF_Free() == 1, "one sector free");
	/* LAST is the last: it can grow by the free sector, over its own place; its data moves up one sector */
	fill_data(100, 0x60);
	CHECK(!put(100, "LAST", 0x1800, 0x45) && has_data(100, 0x60) && SHELF_Free() == 0, "grown over its own place, data kept");
	/* and shrinks again: the data moves down one */
	CHECK(!put(100, "LAST", 0x800, 0x46) && has_data(100, 0x60), "shrunk, data kept");
	fill_data(30, 0x50);
	const char *why = put(30, "ONE", 0x3800, 0x55);
	CHECK(why && !strcmp(why, "no room"), "no room for a bigger one");
	CHECK(find(30) && find(30)->size == 0x800 && has_data(30, 0x50), "and the old one is still there with its data");
	SHELF_Init();
	CHECK(find(30) && has_data(30, 0x50), "after a restart too");
}

static bool yes(const ModHead_t *h) { (void)h; return true; }

static const char *big(uint32_t size, uint8_t fill)
{
	uint32_t crc = make(40, "BIG", size, fill);
	const char *why = SHELF_Begin(size);

	for (uint32_t o = 0; !why && o < size; o += 256u)
		why = SHELF_Page(o, img + o, 256);
	return why ? why : SHELF_End(crc, yes);
}

static void big_and_twins(void)
{
	fresh();
	CHECK(!big(0x5000, 0x66), "a big one installed");
	fill_data(40, 0x70);
	CHECK(!big(0x6000, 0x67) && has_data(40, 0x70), "its update keeps the data");

	/* the power went between the new head and the old one's end: two heads */
	fresh();
	CHECK(!put(30, "ONE", 0x800, 0x11), "installed");
	memcpy(ext + EXTFLASH_APPS_LO + 20u * MAP_SECTOR, ext + EXTFLASH_APPS_LO + find(30)->sector * MAP_SECTOR, 0x1000);
	CHECK(!put(31, "TWO", 0x800, 0x22), "another one");
	SHELF_Init();
	CHECK(!SHELF_Remove(30), "removed");
	SHELF_Init();
	CHECK(!find(30) && find(31), "it does not come back");

	fresh();
	CHECK(!put(30, "ONE", 0x800, 0x11), "installed");
	memcpy(ext + EXTFLASH_APPS_LO + 1u * MAP_SECTOR + 9u * MAP_SECTOR, ext + EXTFLASH_APPS_LO + MAP_SECTOR, 0x1000);
	CHECK(!put(30, "ONE", 0x800, 0x77), "updated with a second head on the shelf");
	uint16_t size = find(30)->size;
	uint32_t c = find(30)->crc;
	SHELF_Init();
	CHECK(find(30) && find(30)->crc == c && find(30)->size == size, "the new one is the one after a restart");
	CHECK(ext[EXTFLASH_APPS_LO + 10u * MAP_SECTOR] == 0xFF, "and the second head is gone");
}

/* Sean's radio on 2026-12-29: 41 apps, 54 sectors free in twelve holes, the longest 11, and a big app of 13 to update.
 * {first sector, sectors}; the holes are what is between. */
static const uint8_t MAP41[][2] = {
	{ 1, 3 }, { 4, 3 }, { 7, 3 }, { 10, 3 }, { 24, 3 }, { 27, 3 }, { 30, 3 }, { 33, 3 }, { 36, 4 }, { 40, 3 }, { 51, 3 }, { 55, 3 },
	{ 58, 3 }, { 61, 3 }, { 64, 13 }, { 77, 3 }, { 81, 4 }, { 90, 3 }, { 93, 3 }, { 96, 3 }, { 99, 4 }, { 103, 3 }, { 106, 5 },
	{ 111, 5 }, { 116, 7 }, { 123, 3 }, { 129, 4 }, { 133, 6 }, { 139, 3 }, { 150, 4 }, { 154, 3 }, { 157, 4 }, { 164, 3 },
	{ 170, 6 }, { 180, 4 }, { 184, 7 }, { 191, 10 }, { 201, 14 }, { 218, 7 }, { 225, 13 }, { 238, 14 },
};
#define N41 (sizeof MAP41 / sizeof MAP41[0])

static void pieces_make(void)
{
	char name[13];

	fresh();
	for (unsigned i = 0; i < N41; i++) {
		uint32_t size = (MAP41[i][1] - 2u) * 0x1000u - 0x100u;
		uint8_t id = (uint8_t)(100u + i);
		snprintf(name, sizeof name, "A%u", i);
		if (size > MAP_RUN_LEN) {
			uint32_t crc = make(id, name, size, (uint8_t)i);
			if (SHELF_Begin(size))
				fails++;
			for (uint32_t o = 0; o < size; o += 256u)
				if (SHELF_Page(o, img + o, 256))
					fails++;
			if (SHELF_End(crc, yes))
				fails++;
		} else if (put(id, name, size, (uint8_t)i))
			fails++;
		fill_data(id, (uint8_t)(i * 3u));
	}
	/* they lie one after another now: from the last, each to where it is on the radio */
	for (unsigned i = N41; i--; ) {
		uint8_t *b = ext + EXTFLASH_APPS_LO;
		uint32_t from = find((uint8_t)(100u + i))->sector, to = MAP41[i][0], n = MAP41[i][1];
		if (from == to)
			continue;
		memmove(b + to * 0x1000u, b + from * 0x1000u, n * 0x1000u);
		memset(b + from * 0x1000u, 0xFF, (to - from < n ? to - from : n) * 0x1000u);
	}
	SHELF_Init();
}

static bool whole41(int but)              /* each app there: its image as its CRC says, and its data */
{
	unsigned n = 0;

	for (int i = 0; SHELF_App(i); i++) {
		const ShelfApp_t *a = SHELF_App(i);
		const uint8_t *b = ext + EXTFLASH_APPS_LO + a->sector * 0x1000u;
		if (PATCH_Crc32(0, b + 0x100, a->size) != a->crc || (a->id != but && !has_data(a->id, (uint8_t)((a->id - 100u) * 3u))))
			return false;
		n++;
	}
	return n == N41;
}

static void pieces(void)
{
	static uint8_t was[sizeof ext];
	const uint32_t size = 11u * 0x1000u - 0x100u;
	int total, lost = 0;

	pieces_make();
	CHECK(whole41(0) && SHELF_Free() == 54, "41 apps, 54 sectors free in pieces");
	memcpy(was, ext, sizeof ext);
	const char *why = SHELF_Begin(size);
	CHECK(!why, "a big one of 13 sectors gets its room");
	CHECK(whole41(0) && SHELF_Free() == 54, "and every app is whole, with its data");
	SHELF_Init();
	CHECK(whole41(0), "after a restart too");

	uint32_t crc = make(114, "A14", size, 0x99);
	why = SHELF_Begin(size);
	for (uint32_t o = 0; !why && o < size; o += 256u)
		why = SHELF_Page(o, img + o, 256);
	if (!why)
		why = SHELF_End(crc, yes);
	CHECK(!why && whole41(0) && find(114)->crc == crc, "the update goes in and keeps its data");

	/* the power goes after each erase or program on the way */
	memcpy(ext, was, sizeof ext);
	SHELF_Init();
	ops = 1000000;
	(void)SHELF_Begin(size);
	total = 1000000 - ops;
	for (int k = 0; k < total; k++) {
		memcpy(ext, was, sizeof ext);
		ops = -1;
		SHELF_Init();
		ops = k;
		(void)SHELF_Begin(size);
		ops = -1;
		SHELF_Init();
		lost += !whole41(0);
		if (k % 16 == 0 && SHELF_Begin(size))      /* and it can be asked again */
			lost++;
	}
	printf("      %d places for the power to go\n", total);
	CHECK(total > 20 && !lost, "the power goes anywhere on the way: no app and no data lost");

	memcpy(ext, was, sizeof ext);
	SHELF_Init();
	why = SHELF_Begin(0xBF00);
	CHECK(!why && whole41(0), "the biggest there is, too");
}

/* a module of the main flash at at, or (copy) a copy of a shelf app there */
static void head_at(uint32_t at, bool copy, uint32_t size, uint32_t data_load, uint32_t data_len)
{
	ModHead_t *h = (ModHead_t *)(uintptr_t)at;

	memset(h, 0, sizeof *h);
	h->magic = MOD_MAGIC;
	h->layout = MAP_LAYOUT;
	h->api_major = API_MAJOR;
	h->size = size;
	h->units = 1;
	h->id = copy ? 50 : 51;
	h->flags = copy ? MOD_F_RUN | MOD_F_SHARED : MOD_F_SHARED;
	h->def = at + 0x100;
	h->data_start = MOD_RAM;
	h->data_end = h->bss_end = MOD_RAM + data_len;
	h->data_load = data_load;
}

static void *m;                           /* the modules area, where the radio has it */

static void loader(void)
{
	memset(m, 0xFF, MAP_END - MAP_MODULES);
	head_at(MAP_MODULES, true, 0x1800, MAP_MODULES, 0);                   /* a copy of two sectors */
	head_at(MAP_MODULES + MAP_SECTOR, false, 0x400, MAP_MODULES + MAP_SECTOR, 0);
	memset(ext, 0xFF, sizeof ext);
	SHELF_Init();
	MODULES_Init();
	CHECK(MODULES_Head(0) == (const ModHead_t *)(uintptr_t)(MAP_MODULES + MAP_SECTOR),
	      "an app written over part of an old copy is found");
	head_at(MAP_MODULES, false, 0x400, 0xFFFFFF00u, 0x200);
	CHECK(!MODULES_Good((const ModHead_t *)(uintptr_t)MAP_MODULES), "data that wraps the address space: refused");
}

int main(void)
{
	m = mmap((void *)(uintptr_t)MAP_MODULES, MAP_END - MAP_MODULES, PROT_READ | PROT_WRITE,
	         MAP_PRIVATE | MAP_ANONYMOUS | MAP_FIXED, -1, 0);
	if (m != (void *)(uintptr_t)MAP_MODULES) {
		printf("skip  no memory at the radio's addresses\n");
		return 0;
	}
	memset(m, 0xFF, MAP_END - MAP_MODULES);
	shelf();
	big_and_twins();
	pieces();
	loader();
	CHECK(!bad, "no program over unerased bytes");
	printf(fails ? "shelf_host: %d FAILED\n" : "shelf_host: all passed\n", fails);
	return fails != 0;
}

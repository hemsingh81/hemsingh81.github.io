---
title: The driver across the street that nobody found
kind: js
topic: System design
level: Medium
minutes: 25
read: sd-case-proximity
summary: Search drivers with grid cells, look over the border of a cell, and forget old places.
---

## Story

A taxi app must find drivers near a customer. Looking at all 40,000 drivers for each request is too slow. So Vivek cut the city map into squares, called cells, of 1 kilometre. The app only looks at the drivers in the cell of the customer. It is very fast.

Then Usha calls support. She sees a free taxi across the street, but the app says "no driver near you". The border between two cells runs through the middle of her street. Another customer waits for a driver who left this cell an hour ago. Please repair both.

## Your task

Repair the class `DriverMap({ cellSize })`. All places and distances are in metres on a flat map. `x` and `y` can be negative.

1. `move(id, x, y)` sets the place of a driver. After it, the driver is only in the new place.
2. `near(x, y, radius)` returns the ids of all drivers with a distance of `radius` or less, the nearest first.
3. The radius can be bigger than one cell.
4. `near` may not go through all drivers. Look only at cells that the circle can touch.

## Starter

```js
class DriverMap {
  constructor({ cellSize }) {
    this.cellSize = cellSize;
    this.cells = new Map();   // "3,-2" -> Map of driver id -> { x, y }
  }

  cellOf(x, y) {
    return `${Math.floor(x / this.cellSize)},${Math.floor(y / this.cellSize)}`;
  }

  move(id, x, y) {
    const cell = this.cellOf(x, y);
    if (!this.cells.has(cell)) this.cells.set(cell, new Map());
    // Work here
    this.cells.get(cell).set(id, { x, y });
  }

  near(x, y, radius) {
    const found = [];
    // Work here: which cells do we look at?
    const drivers = this.cells.get(this.cellOf(x, y)) || new Map();
    for (const [id, place] of drivers) {
      const distance = Math.hypot(place.x - x, place.y - y);
      if (distance <= radius) found.push({ id, distance });
    }
    return found.sort((a, b) => a.distance - b.distance).map((driver) => driver.id);
  }
}
```

## Check

```js
const mapWith = (places, cellSize = 1000) => { const map = new DriverMap({ cellSize }); for (const [id, x, y] of places) map.move(id, x, y); return map; };

test("Finds drivers in the same cell, the nearest first", async () => {
  const map = mapWith([["far", 900, 500], ["near", 510, 500], ["middle", 500, 650]]);
  equal(map.near(500, 500, 450), ["near", "middle", "far"], "All three are in the circle.");
  equal(map.near(500, 500, 200), ["near", "middle"], "Now the radius is only 200 metres.");
});

test("Finds the driver across the street, in every direction", async () => {
  const map = mapWith([["east", 1010, 500], ["west", -20, 500], ["north", 500, 1030], ["south", 500, -40]]);
  equal(map.near(995, 500, 50), ["east"], "The customer stands 5 metres before the border.");
  equal(map.near(5, 500, 50), ["west"], "The map goes on below 0.");
  equal(map.near(500, 995, 50), ["north"], "The border in the other direction.");
  equal(map.near(500, 5, 50), ["south"], "The border in the other direction, below 0.");
  equal(mapWith([["corner", 1010, 1010]]).near(990, 990, 50), ["corner"], "The cell behind the corner.");
});

test("A driver who moved is only in the new place", async () => {
  const map = mapWith([["d1", 100, 100], ["d2", 200, 100]]);
  map.move("d1", 5000, 5000);
  equal(map.near(100, 100, 300), ["d2"], "Driver d1 drove away.");
  equal(map.near(5000, 5000, 300), ["d1"], "Driver d1 is here now.");
  map.move("d1", 5050, 5000);
  equal(map.near(5000, 5000, 300), ["d1"], "Driver d1 moved 50 metres. The driver must be found once.");
  map.move("d1", 100, 100);
  equal(map.near(100, 100, 300), ["d1", "d2"], "Driver d1 came back.");
});

test("Works when the radius is bigger than a cell", async () => {
  const map = mapWith([["a", 2700, 500], ["b", -1900, 500], ["c", 500, 3100], ["d", 500, 500]]);
  equal(map.near(500, 500, 2500), ["d", "a", "b"], "The radius is 2,500 metres, a cell has 1,000.");
});

test("Counts a driver on the edge of the circle, but no driver outside", async () => {
  const map = mapWith([["edge", 300, 400], ["outside", 301, 400], ["square", 499, 499]]);
  equal(map.near(0, 0, 500), ["edge"], "The driver 'edge' is exactly 500 metres away.");
  equal(new DriverMap({ cellSize: 1000 }).near(0, 0, 500), [], "A map without drivers:");
});

test("Is fast with 40,000 drivers", async () => {
  const map = new DriverMap({ cellSize: 1000 });
  for (let i = 0; i < 40000; i++) map.move("d" + i, (i * 7919) % 100000, (i * 104729) % 99991);
  const startedAt = Date.now();
  let asked = 0;
  while (asked < 1500 && Date.now() - startedAt < 300) { map.near((asked * 613) % 100000, (asked * 977) % 99991, 800); asked++; }
  equal(asked, 1500, "1,500 customers must get an answer in 0.3 seconds. Answered in this time:");
});
```

## Hint 1

Draw four cells on paper and put the customer near the corner where they meet. Draw a circle around this customer. How many cells does the circle touch?

## Hint 2

The circle goes from `x - radius` to `x + radius`. The cell numbers of these two values tell you which columns to look at. Do the same with `y`. For the second fault, the map must remember in which cell each driver is now.

## Hint 3

Two loops: `for (let cx = Math.floor((x - radius) / size); cx <= Math.floor((x + radius) / size); cx++)`, and the same for `cy`. Keep a second `Map` from the driver id to the cell. In `move`, delete the driver from the old cell first.

## Solution

```js
class DriverMap {
  constructor({ cellSize }) {
    this.cellSize = cellSize;
    this.cells = new Map();    // "3,-2" -> Map of driver id -> { x, y }
    this.cellNow = new Map();  // driver id -> the cell where the driver is now
  }

  number(value) {
    return Math.floor(value / this.cellSize);
  }

  move(id, x, y) {
    this.cells.get(this.cellNow.get(id))?.delete(id); // leave the old cell

    const cell = `${this.number(x)},${this.number(y)}`;
    if (!this.cells.has(cell)) this.cells.set(cell, new Map());
    this.cells.get(cell).set(id, { x, y });
    this.cellNow.set(id, cell);
  }

  near(x, y, radius) {
    const found = [];
    // All cells that the circle can touch
    for (let cx = this.number(x - radius); cx <= this.number(x + radius); cx++) {
      for (let cy = this.number(y - radius); cy <= this.number(y + radius); cy++) {
        for (const [id, place] of this.cells.get(`${cx},${cy}`) || []) {
          const distance = Math.hypot(place.x - x, place.y - y);
          if (distance <= radius) found.push({ id, distance }); // a cell is only a first guess
        }
      }
    }
    return found.sort((a, b) => a.distance - b.distance).map((driver) => driver.id);
  }
}
```

## Why it works

The cells answer a cheap question: "who can be near?" The distance answers the exact one: "who is near?" You need both. A search in only one cell is wrong exactly at the borders, so it passes most tests and fails in a real street.

The size of the cell is a choice. Small cells mean many cells for each search. Big cells mean many drivers in each cell. A size near the usual radius is a good start.

The Earth isn't flat, so real maps use ready cells: geohash, S2 or H3. They have the same border problem, and their libraries can give you the neighbour cells. Redis, Cosmos DB and Azure SQL have searches for places built in.

## Try next

At a cricket stadium, 3,000 drivers wait in one cell. Return only the nearest ten. Can you stop early, before you look at all cells?

---
title: Nobody stays on the shore
kind: python
topic: Data
level: Medium
minutes: 25
read: py-tests
summary: This time, you write the tests and not the program. Six wrong versions of one small function are waiting, and your tests should catch each of them.
---

## Story

Babu has a cousin with a lake and six boats. On Sunday, the school comes for a day out. The cousin's son has written a function that puts the children into the boats, and he's very proud of it. Last year, his first version forgot the last three children. They stood on the shore and waved, and everybody in the boats waved back. The teacher counted at lunch. This year, she says, nobody goes near the water before there are tests.

## Your task

`boats(names, size)` is finished and right. You can read it in the starter. These are its rules:

1. Each child is in exactly one boat, and the children stay in the same order.
2. A boat is full before the next one begins. Only the last boat may have free places.
3. No children, no boats: `boats([], 6)` gives back `[]`.
4. A `size` below 1 is a mistake. Then it stops with a `ValueError`.
5. The list that it gets stays as it was.

Write test functions for these rules. The name of each one begins with `test_`, and it uses `assert`. `parametrize` is allowed, but don't use fixtures here. Two are there already, but they're weak. The check runs your tests with the right function, and then with six wrong ones. With each wrong one, at least one of your tests must turn red.

## Starter

```python
import pytest

def boats(names, size):
    if size < 1:
        raise ValueError("A boat needs at least one place.")
    return [names[i:i + size] for i in range(0, len(names), size)]

def test_it_gives_back_boats():
    assert boats(["Asha", "Babu"], 6)

def test_two_boats():
    assert len(boats(["Asha", "Babu", "Lata", "Raju"], 2)) == 2

# Write more tests here
```

## Check

```python
_right_boats = boats

def _cases(f):
    """One empty case, or the cases of @pytest.mark.parametrize."""
    result = [{}]
    for mark in getattr(f, "pytestmark", []):
        if mark.name == "parametrize":
            names, values = mark.args[:2]
            if isinstance(names, str):
                names = [n.strip() for n in names.split(",")]
            rows = [getattr(v, "values", v) if len(names) > 1 or hasattr(v, "values") else (v,) for v in values]
            result = [{**old, **dict(zip(names, row))} for old in result for row in rows]
    return result

def _red(version):
    """The names of the learner's tests that fail with this version."""
    space, failed = globals(), []
    space["boats"] = version
    try:
        for name, f in list(space.items()):
            if name.startswith("test_") and callable(f):
                for case in _cases(f):
                    try:
                        f(**case)
                    except BaseException:
                        failed.append(name)
                        break
    finally:
        space["boats"] = _right_boats
    return failed

def _caught(version, hint):
    equal(_red(_right_boats), [], "With the right function, all your tests must be green.")
    ok(_red(version), hint)

@test("With the right function, all your tests are green")
def _():
    equal(_red(_right_boats), [], "These tests are red, although the function is right.")

@test("They catch: the last children stay on the shore")
def _():
    _caught(lambda names, size: [b for b in _right_boats(names, size) if len(b) == size], "A boat that isn't full disappears here, and all your tests are green.")

@test("They catch: one child too many in each boat")
def _():
    _caught(lambda names, size: [names[i:i + size + 1] for i in range(0, len(names), size)] if size > 0 else _right_boats(names, size), "Some children sit in two boats here, and all your tests are green.")

@test("They catch: the children are in another order")
def _():
    _caught(lambda names, size: _right_boats(sorted(names, reverse=True), size), "The order is wrong here, and all your tests are green.")

@test("They catch: an empty boat for nobody")
def _():
    _caught(lambda names, size: _right_boats(names, size) or [[]], "Without any children, there's still one boat here, and all your tests are green.")

@test("They catch: a boat with no places")
def _():
    _caught(lambda names, size: _right_boats(names, size) if size > 0 else [], "A size of 0 goes through without an error here, and all your tests are green.")

@test("They catch: the list of the teacher is empty afterwards")
def _():
    def eats(names, size):
        result = _right_boats(list(names), size)
        names.clear()
        return result
    _caught(eats, "This one empties the list that it gets, and all your tests are green.")
```

## Hint 1

Don't ask how many boats there are. Compare the whole result: `assert boats(["Asha", "Babu", "Lata"], 2) == [["Asha", "Babu"], ["Lata"]]`. Which of the wrong versions does this one line catch?

## Hint 2

Choose names that aren't in the order of the alphabet, and also not in the opposite order. For the empty list, compare with `[]`. `assert not boats([], 6)` works here, but it would also accept `None`. `==` is stricter.

## Hint 3

For the error: `with pytest.raises(ValueError):`, and under it the call `boats(["Asha"], 0)`. For the last rule: make a list, call the function with it, and then compare the list with what was in it before.

## Solution

```python
import pytest

def boats(names, size):
    if size < 1:
        raise ValueError("A boat needs at least one place.")
    return [names[i:i + size] for i in range(0, len(names), size)]

def test_the_last_boat_isnt_full():
    names = ["Lata", "Asha", "Raju", "Babu", "Geeta"]
    assert boats(names, 2) == [["Lata", "Asha"], ["Raju", "Babu"], ["Geeta"]]

def test_all_boats_are_full():
    assert boats(["Lata", "Asha"], 1) == [["Lata"], ["Asha"]]

def test_no_children_no_boats():
    assert boats([], 6) == []

def test_a_boat_without_places_is_a_mistake():
    with pytest.raises(ValueError):
        boats(["Asha"], 0)

def test_the_list_stays_as_it_was():
    names = ["Raju", "Babu"]
    boats(names, 6)
    assert names == ["Raju", "Babu"]
```

## Why it works

- The first test compares the whole result with an answer that you've written by hand. So it finds a lost child, a child in two boats, and a wrong order, all at once.
- `assert boats(...)` alone is true for almost everything. A test like that is nearly asleep.
- `len(...) == 2` counts the boats, and not the children. If everybody sits in the wrong boat, it's still green.
- The empty list, the size 0 and the unchanged input are three questions that nobody asks on a sunny day. Each needs a test of its own.
- Changing the program on purpose and looking if the tests notice it has a name: **mutation testing**. There are tools that make such wrong versions by themselves.

On Sunday, 32 children come. Five boats are full, and the sixth one carries two. The teacher counts at the shore, she counts on the island, and she counts at lunch. It's 32 each time. Only one person is standing on the shore and waving. It's the cousin's son. Nobody had put him on the list.

## Try next

1. Write one test with `@pytest.mark.parametrize` for the sizes 1, 2, 5 and 6. What must stay the same for every size?
2. Write a seventh wrong version that all your tests let through. Then write the test that catches it.
3. The function puts two children alone into the last boat. Is that a good rule? Whom would you ask?

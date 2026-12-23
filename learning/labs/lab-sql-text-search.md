---
title: The help page that couldn't find "refunds"
kind: sql
topic: Data
level: Medium
minutes: 30
read: rag-hybrid-rerank, db-indexing
summary: Search help articles by words and not by letters, show the best article first, and make it fast with an index.
---

## Story

The help page of a shop has a search box. Behind it is a query with `ilike`. Kavya from customer support reads what people type: "refunds late". The box finds nothing, although there is an article "Your refund is late". Other people type "late", and one result is about cleaning a metal plate, because "plate" has the same letters inside. So they give up and call. Kavya's team answers the same question 60 times a day. A colleague wants to buy a search product. Anjali first wants to try what PostgreSQL can already do. It knows words, not only letters, and it can say which article fits best.

## Your task

1. Add a column `search` of the type `tsvector` to `articles`. It holds the words of `title` and `body` (`english`), and it is correct for new and changed articles too.
2. A word in the title counts more than a word in the body.
3. Create an index, so that a search doesn't read the whole table.
4. Your last statement searches for `refunds late`. Return `id` and `title`, the best article first, at most 5 rows.

## Setup

```sql
create table articles (
  id    int primary key,
  title text not null,
  body  text                    -- a new article can still be empty
);

insert into articles values
  (1, 'How to pay by card',       'If your card is refused, wait an hour. A late refund of the bank can also use up your limit. Refunds need some days.'),
  (2, 'Your refund is late',      'Money goes back to your card within five working days.'),
  (3, 'Change your address',      'You can change the address until the parcel leaves our store.'),
  (4, 'Refunds for a gift',       'The person who paid gets the money back.'),
  (5, 'When a parcel comes late', 'Look at the tracking page first. Then call the driver.'),
  (6, 'Late delivery and refund', null),
  (7, 'Clean the metal plate',    'Use a dry cloth for the plate, never water.');

-- Many other articles, so that an index is worth it
insert into articles
select n, 'Lamp model ' || n, 'This lamp has the size ' || n % 90 || ' and needs a bulb of type ' || n % 13 || '.'
from generate_series(100, 8000) as n;

analyze articles;
```

## Starter

```sql
-- Compares letters. The text "refunds late" must stand in the article exactly like this.
select id, title
from articles
where title ilike '%refunds late%'
   or body  ilike '%refunds late%'
order by id
limit 5;
```

## Check

```js
const find = async (words) => (await q(`select id from articles where search @@ websearch_to_tsquery('english', '${words}') order by id`)).map((r) => r.id);
const first = rows.map((r) => Number(r.id));

test("The search for refunds late finds the three articles with both words", async () => {
  equal([...first].sort((a, b) => a - b), [1, 2, 6], "The ids in your result are wrong. An article must have both words, in any form.");
});

test("Articles with the words in the title come first", async () => {
  equal(first.length > 0 && first[first.length - 1], 1, "Article 1 has the words only in its body, so it must be last. The last id is wrong.");
});

test("The column search knows words and their forms, also when the body is empty", async () => {
  equal(await find("refunding"), [1, 2, 4, 6], "Articles for the word refunding.");
  equal(await find("late"), [1, 2, 5, 6], "Articles for the word late. A plate isn't late.");
});

test("A new and a changed article are found at once", async () => {
  await q("insert into articles (id, title, body) values (9001, 'Voucher', 'You can use a voucher only one time.')");
  equal(await find("vouchers"), [9001], "Article 9001 was added after your SQL.");
  await q("update articles set title = 'Coupon', body = 'You can use a coupon only one time.' where id = 9001");
  equal([await find("vouchers"), await find("coupons")], [[], [9001]], "Article 9001 now speaks about a coupon.");
});

test("The search uses an index", async () => {
  await fails("analyze articles");
  const p = await plan("select id from articles where search @@ websearch_to_tsquery('english', 'refund')");
  ok(!p.includes("Seq Scan"), `PostgreSQL reads the whole table. The plan is: ${p}`);
});
```

## Hint 1

`to_tsvector('english', text)` makes a list of words in their basic form: "refunds" and "refund" become the same. `websearch_to_tsquery('english', 'refunds late')` does the same with the search text. The operator `@@` asks if both fit together.

## Hint 2

A generated column stays correct by itself: `add column search tsvector generated always as ( ... ) stored`. Give weights with `setweight(to_tsvector('english', title), 'A')` and `'B'` for the body, and connect both with `||`. What is the result when `body` is NULL?

## Hint 3

Write `coalesce(body, '')`, or the whole value becomes NULL for an empty article. The right index for a `tsvector` is `using gin (search)`. Sort with `order by ts_rank(search, websearch_to_tsquery('english', 'refunds late')) desc`.

## Solution

```sql
alter table articles
  add column search tsvector generated always as (
    setweight(to_tsvector('english', title), 'A') ||               -- the title counts more
    setweight(to_tsvector('english', coalesce(body, '')), 'B')     -- NULL would delete everything
  ) stored;

create index articles_search on articles using gin (search);

select a.id, a.title
from articles a,
     websearch_to_tsquery('english', 'refunds late') as query
where a.search @@ query
order by ts_rank(a.search, query) desc, a.id
limit 5;
```

## Why it works

`ilike` compares letters, so a small difference finds nothing, and `%` at the beginning makes a normal index useless. Full-text search first turns text into basic word forms. The GIN index works like the index at the end of a book: for each word, it knows the articles. The rank then sorts only the few hits.

Use `websearch_to_tsquery` for text from people. It accepts quotes and a minus, and it gives no error for strange input. Always send the text as a parameter.

This search knows words, not meaning. "Money back" doesn't find "refund". For that, teams add a vector search and join both results. Azure AI Search offers both together. In EF Core, the Npgsql provider supports `tsvector` columns and the index.

## Try next

Search for `money back`, then for `refund -gift`. Then add a column `language`: which word forms would a Hindi article need?

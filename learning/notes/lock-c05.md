---
title: Pothi Bazaar · Case 5 · The search box that took orders
track: The Security Case Files
date: 2026-12-23
summary: In one week, a shop for used books sells rare editions for one rupee, shows a blinking horse in a review, and saves a cover that is not a picture. And lunch at Tala Chabi is far too hot.
guess: C
decide: C
---

A shop for used books has three strange troubles in one week. This chapter teaches the whole family of injection holes: in databases, web pages, commands, server requests and AI prompts. One idea explains them all, but each member needs its own guard. An old cookbook will help.

## Learning objectives

After reading this page, you'll be able to:

- Recognise injection in five forms, and find the places where your own system is open to it.
- Send values to a database so that they can never become orders.
- Show text from strangers on a web page without letting it act.
- Let a server fetch a link from a user without opening the inside network.
- Say what a web firewall can do, what it can't, and how to limit the damage when a guard fails.

## In short

> [!TIP]
> **Want to solve it yourself?** The ending is closed below. Jump to section 1 and come back later.

At Pothi Bazaar, 318 books suddenly cost 1 rupee. A review shows a blinking horse. And one "book cover" is a page from an inside system.

All three have the same cause. The shop takes text from outside and glues it into something that a machine will *obey*: a database command, a web page, a request from its own server. The machine can't see which part came from the shop and which part from the visitor.

There was a clue for years: nobody could search for the author D'Souza. The little mark in the name broke the command.

**Text from outside must stay text.** The repair gives values their own road, encodes text for the place where it's shown, and lets the server fetch only from known places. The web account loses the right to change prices. The web firewall stays, as a helper.

This card sums up the case.

| Card | The guest who gives orders |
|---|---|
| The trick | Text from outside is written so that a machine reads part of it as a command |
| What was trusted | That people type names into a name field |
| Who should have checked | The code that builds the command: it must keep orders and values apart |
| First sign in the logs | Syntax errors in the database, pages that break on unusual text, a server that calls inside addresses |
| Guard that stops it | Parameters, output encoding, allow lists; for each machine its own |
| Guard that notices it | An alarm on syntax errors, on blocked page code, and on refused outgoing calls |
| Guard that limits the damage | An account with few rights, a page policy, a closed road from the server to the inside |
| Cheapest first step | Search for a name with an apostrophe, on your own test system |
| What the guards can't do | They don't know what's sensible. A price of 1 rupee is a perfectly valid value |

> **Related tracks:** [Injection in web APIs, in depth](#sec-owasp-web-api/h-4-injection-when-data-becomes-code) · [The server that fetches](#sec-owasp-web-api/h-8-ssrf-the-receipt-fetcher-that-knocked-on-the-metadata-door) · [Hidden orders to an AI](#aic-c11) · [Safe pages with React](#react-security)

## Words you need

Most of these words are names for the same mistake in different places.

| Word | Simple meaning |
|---|---|
| Injection | Text from outside becomes part of a command, and a machine obeys it |
| Interpreter | A program that reads text and does what it says: a database, a browser, a command line |
| SQL injection | The interpreter is the database |
| XSS (cross-site scripting) | The interpreter is the browser of *another* visitor |
| SSRF (server-side request forgery) | A user makes your server call an address that the user couldn't reach |
| Prompt injection | The interpreter is a language model |
| Parameter | A gap in a command. The value for the gap travels separately |
| Output encoding | Writing special characters so that they're shown and not obeyed |
| CSP (content security policy) | A header that tells the browser which code may run on this page |
| Allow list | A list of what's permitted. Everything else is refused |
| Least privilege | Each account can do only what its job needs |
| WAF | Web application firewall: it reads requests and stops those that look bad |

## 1 · The call

**Monday 18 May 2026, 10:31. The office of Tala Chabi, Lucknow.**

Somnath has cooked. He has never cooked before, so he announces it twice. On his desk stands a large steel pot, and beside it lies an old book with a stained cover: *One Hundred Easy Lunches*.

"Two rupees a page," he says proudly. "I mean, twenty for the book. From Pothi Bazaar."

"That's interesting," says Damayanti, with the telephone in her hand. "Because that's Pothi Bazaar."

Gopinath Mishra, the founder, is on the screen. Behind him, shelves go up into the dark. *Pothi* is an old word for a book, and he looks as if he has read them all last night.

"This morning I sold a signed first edition of 1931," he says. "For one rupee."

"That *is* cheap," says Padmaja.

"My packer noticed it. She came to me and asked, 'Is this a present?'" He takes off his glasses. "I've looked. 318 books cost one rupee. They're the 318 most expensive ones. And there's more. A review of our best-selling novel shows a horse."

"A horse?"

"It blinks. It jumps up in front of the page. And one of our sellers has a book cover that isn't a picture. It's a table, full of numbers. *Our* numbers."

"Someone has got the administrator's password," says Somnath, and reaches for his red notebook. "Someone very good."

"Nobody has signed in as administrator since Thursday," says Gopinath. "I'm the administrator. I was at a wedding."

"What did we trust?" asks Damayanti. She waits.

"The customers," says Gopinath at last. "They only type."

The shop is a website with one database behind it. Sellers add their books, and customers search, order and write reviews. A web firewall stands in front, but it's set to "watch only", because someone was afraid to lose customers.

| Metric | Value |
|---|---|
| Books on offer | 1.2 million, from 3,400 sellers |
| Searches | 26,000 a day |
| Orders | 1,900 a day |
| Books at 1 rupee | 318, with a normal price of 2,150 rupees on average |
| Sold at 1 rupee before 09:05 | 143 books in 57 orders, so 143 × 2,150 = **307,450 rupees** of normal value |
| Already sent | 14 books in 9 parcels |
| Database accounts for the website | 1, used by every page |
| Team | 11 people, 4 of them write code |

**Your guess.** Three strange things happen in one week. What's behind them?

- **A.** Somebody has the password of an administrator, and plays with the price list, the reviews and the covers.
- **B.** Three separate faults came in with the newest release, and it's only bad luck that they appeared together.
- **C.** In three places, the shop mixes text from outside into its own commands, and machines obey the mixture.

## 2 · How it should work

A database, a browser and a command line have something in common. They read text and do what it says. We call them **interpreters**.

Each command has two kinds of parts. There are *orders*, such as "search in books". And there are *values*, such as the name of an author. Orders come from the programmer. Values come from the whole world. The rule is simple: a value may be looked at, but never obeyed.

```mermaid
flowchart TD
  user["Text from outside<br/>search, review, link"]
  code["The shop's code<br/>keeps orders and values apart"]
  db["Database<br/>order with a gap"]
  page["Browser<br/>text shown, not run"]
  fetch["Fetcher<br/>known places only"]
  ai["AI summary<br/>no tools, no rights"]
  user --> code
  code -- "value beside the order" --> db
  code -- "encoded for the page" --> page
  code -- "address checked" --> fetch
  code -- "marked as foreign" --> ai
```

- **For the database**, the value travels beside the order. The two never mix.
- **For the browser**, order and value must share one text. So special characters are written in a harmless form.
- **For the fetcher**, the text is an address. So the question isn't "how is it written?", but "may we go there?".
- **For an AI model**, there's no clean separation today. So you limit what the model can do.

### One request, step by step

This is a safe search. Look at the moment when the database decides what to do.

```mermaid
sequenceDiagram
  participant C as Customer
  participant S as Shop code
  participant D as Database
  C->>S: Search for D'Souza
  S->>D: Order with a gap, find books where author is VALUE 1
  D->>D: Read the order and make a plan
  S->>D: VALUE 1 is D'Souza
  D->>D: Compare each author with this text
  D-->>S: 12 books
  S->>S: Encode titles for the page
  S-->>C: The page with 12 books
```

The plan is fixed before the value is used. A value can contain any character, even a whole command. It's only compared. It has come too late to give orders.

### Who trusts whom

The third column shows where the shop hoped, and didn't check.

| Who | Trusts what | Is it checked? | By whom |
|---|---|---|---|
| Search page | The search text is a name | **No** | Nobody |
| Database | A command from the shop was written by the shop | No, and it can't be | Nobody |
| Browser of a customer | Code on the page of the shop comes from the shop | **No** | Nobody |
| Cover fetcher | A link leads to a picture on the internet | **No** | Nobody |
| Inside stock service | Whoever can reach it belongs to us | No | "It's inside" |
| Editors' price page | The person is an editor | Yes | The sign-in |

The last line is the sad one. The front door for prices was well guarded.

### Its family

These are the brothers and sisters. Each has its own interpreter, and so its own guard.

| Relative | Who obeys | The guard that fits |
|---|---|---|
| SQL injection | The database | Parameters |
| The same in other stores | Document databases, search engines | The library's own query objects, and a check that a value is text |
| XSS, saved in a review | Browsers of all readers | Output encoding, and CSP as a second net |
| XSS inside the browser | Page code that puts text into the page | `textContent` in place of `innerHTML` |
| Command injection | The command line of the server | Call a library, or a program with a list of arguments, and no shell |
| SSRF | Your own server | An allow list, checked addresses, closed roads |
| Spreadsheet formulas | The spreadsheet of a colleague | Write cells as text |
| Prompt injection | A language model | Few rights, and a person for important steps |

In the OWASP Top 10 of 2025, injection is A05. SSRF now belongs to A01, broken access control.

## 3 · The day it went wrong

The trouble was found on a Monday. It had started six days earlier, quite softly.

### Why it looked right

The search page is 26 months old. A developer wrote it in one afternoon, and it worked at once. He built the command as a sentence: "find books where the author is *so-and-so*". It was tested with twenty names. All were found.

For reviews, the sellers wanted bold letters. So the page showed the review "as it is". The cover fetcher was a gift for busy sellers: paste a link, and the shop gets the picture for you. For the prices, there was a separate page with a password, and everybody looked at *that* door.

### What happened

These facts were on the table by Monday noon.

| Time | Event |
|---|---|
| Tuesday 12 May, 22:14 to 22:33 | The search page shows 9 errors to one visitor |
| Wednesday 13 May, 01:30 | A new review appears under the best-selling novel. It contains the horse |
| Friday 15 May, 02:05 | A seller account asks for a cover from a link. The shop saves something, and it isn't a picture |
| Friday 15 May, 17:00 | A new release goes live |
| Sunday 17 May, 23:48:07 | 318 prices become 1 rupee, all in the same second |
| Monday 18 May, 06:20 | The first order for one rupee |
| 09:05 | The packer asks if it's a present. 9 h 17 min have passed since the change |
| 10:31 | Gopinath calls |

### The war room

Gopinath brings one developer. The steel pot is still closed, but everybody can smell it.

```plaintext
#one-rupee                                         Monday 18 May

gopinath    10:44  three troubles. do I need three teams?
somnath     10:45  one genius, three attacks. a hoodie, probably
padmaja     10:46  or one release, three bugs. what went live on Friday?
developer   10:47  new colours for the search page
padmaja     10:48  may I delete the colours?
ratnakar    10:49  first the times, please. my watch says 10:53,
                   minus four, 10:49. ok
trivikram   10:52  which account changed the prices?
developer   10:58  shop_web. the account of the website itself
trivikram   10:59  and who may use it?
developer   11:00  every page. search, reviews, orders, all of them
kalindi     11:03  may I ask for one author on the test system, please?
developer   11:03  you have it in writing. which one?
kalindi     11:04  D'Souza
developer   11:05  oh, that never works. it's an old bug
kalindi     11:05  how interesting
```

### You decide

It's 11:10. The shop is open, and people are searching, reading and ordering. What do you do first?

- **A.** Switch the web firewall from "watch only" to "block", with all its rules, because it protects every page at once.
- **B.** Bring back the database of Saturday, so that all the prices are right again and the sale for one rupee is over.
- **C.** Save the logs, close the three features, and take the right to change prices away from the website's account.

Choose first, then open the box.

<details><summary>What happens if you choose…</summary>

**A.** It helps a little, and you'd trust it a lot. It would stop the best-known forms. But the review is already *inside*, and the firewall doesn't see where your own server goes. It also blocks some honest people, such as Mr D'Souza. Use it as a helper, later today.

**B.** The hole would still be open, so the prices could change again tonight. You'd also lose the orders of a day and a half, and write over the traces that you need. Prices can be repaired alone, from the list of price changes.

**C.** This is the best choice. It takes 40 minutes. Afterwards, nobody can change a price through the website, whatever they type. Sellers and readers lose three comforts for a few days.

</details>

## 4 · Following the tracks

The prices can't change any more, and the horse is gone. Now the team works backwards from the prices.

### Step 1 · Who changed the prices?

Each price change is saved in a table, with the database account and the name of the editor. This query groups them.

```sql
SELECT db_account, editor, count(*) AS books,
       min(changed_at) AS first_change, max(changed_at) AS last_change
FROM   price_changes
WHERE  changed_at >= TIMESTAMP '2026-05-15'
GROUP  BY db_account, editor
ORDER  BY books DESC;
```

| db_account | editor | books | first_change | last_change |
|---|---|---|---|---|
| shop_web | (empty) | 318 | 17 May 23:48:07 | 17 May 23:48:07 |
| shop_web | editor 2 | 42 | 15 May 10:12:31 | 16 May 16:40:02 |

The 318 prices changed in one single command, and no editor was signed in. So the administrator's password isn't the way. The website itself gave the order. Which page was busy in that second?

### Step 2 · Ask the log of the search page

Ratnakar lays the web log beside the database log. He has replaced the visitor's text by a description, because a log shouldn't be a recipe.

```plaintext
23:48:06  GET /search
          name   = [text that closes the quote, ends our command
                    and adds a second command about prices]
          status = 200    books found = 0
23:48:07  database, account shop_web
          command 1: SELECT ... FROM books       0 rows
          command 2: UPDATE books ...            318 rows
```

One search arrived, and two commands were carried out. This is the weak code of the search page. **Don't copy it.**

```python
def search(db, name, sort):
    command = ("SELECT title, author, price FROM books"
               f" WHERE author ILIKE '%{name}%' ORDER BY {sort}")
    return db.execute(command).fetchall()
```

- `{name}` is glued into the sentence. The quote marks around it are the only fence.
- If the text itself contains a quote mark, the fence ends there. What follows is read as an order.
- `{sort}` has no fence at all.
- The database library accepted two commands in one call. Many can forbid that.

Then Kalindi asks for the *errors* of the last 90 days. There were 61 syntax errors from the search page.

| Text of the search | Errors |
|---|---|
| D'Souza | 31 |
| D'Costa | 14 |
| O'Henry | 7 |
| [nine attempts by one visitor, on 12 May] | 9 |
| **Sum** | **61** |

"Honest readers have hit this hole 52 times," says Kalindi. "They only wanted a novel."

This chart shows the errors for each day.

```mermaid
xychart-beta
  title "Syntax errors from the search page, 8 to 18 May"
  x-axis ["8", "9", "10", "11", "12", "13", "14", "15", "16", "17", "18"]
  y-axis "Errors" 0 --> 12
  bar [1, 0, 1, 0, 10, 0, 1, 0, 1, 0, 1]
```

The visitor practised on 12 May, for 19 minutes. An alarm on "more than 5 syntax errors in an hour" would have rung five days before the prices changed.

### Step 3 · Read a boring review

The saved text explains the horse: `[a piece of page code in place of a review]`. The browser of each reader found code on a page of the shop, and ran it. 2,140 people opened that page.

But Kalindi is more interested in another review. It's about a textbook of mathematics, and it's a year old. This is the saved text, and what readers see.

```plaintext
saved    Very clear. It proves that for all x<y the rest follows. Buy it!
shown    Very clear. It proves that for all x
```

No visitor did that. The browser saw `<y`, thought that a new page element begins, and swallowed the rest. The page doesn't *show* reviews, it *obeys* them.

### Step 4 · Ask where the server has been

The cover fetcher writes down each address that it calls. Padmaja looks for calls that stayed inside.

```plaintext
15 May    seller  given link            went to           result
02:05:10  3307    [a name outside]      10.20.0.14        200  4,118 bytes  text
02:06:44  3307    [a name outside]      10.20.0.14        200  9,730 bytes  text
02:08:02  3307    [a name outside]      10.20.0.14        200  2,056 bytes  text
02:09:30  3307    [a number address]    169.254.169.254   400  refused
```

- `10.20.0.14` is the stock service. It's inside, so it has no sign-in. It gave a list of suppliers and buying prices to a "colleague": the shop's own server.
- The shop saved the answer as a cover, and showed it to the seller.
- The last address is the metadata service of the cloud. A machine can get a token of its own identity there. Azure refuses requests without a special header, and this fetcher didn't send it. That was luck, and no plan.

The fetcher only checked if the link began with "http". It never asked where the name leads.

### Step 5 · Lunch

At 13:00, Somnath opens the pot. Trivikram is polite and takes a large spoon first. He puts the spoon down very carefully. His ears turn red.

"Water," he says.

Digambar puts tea in front of him. "Milk is better," he says kindly, and moves the cup with the milk nearer.

"How many chillies are in this?" asks Padmaja, with tears in her eyes.

"Twelve," says Somnath. "As it says in the book." He opens page 31 and holds it up. The recipe is printed: potatoes, onions, one chilli, salt. Below it, someone has written in pencil: ***Now add 11 more. Trust me.***

"Who wrote that?" asks Damayanti.

"The book."

"The *cook* wrote the printed part," she says. "Who wrote the pencil?"

Somnath looks at the page for a long time. "A stranger," he says. "For fun." He turns red as well, and it isn't the chillies. "It stood on the same page. So I read it as part of the recipe."

Nobody speaks. Then Kalindi gets up and writes one table on the board.

| Text from outside | Glued into | Obeyed by |
|---|---|---|
| Search text | A database command | The database |
| A review | A web page | Each reader's browser |
| A link for a cover | A request of our own server | The inside network |
| A pencil line | A recipe | Somnath |

### Red herring: "Friday's release broke the shop"

The release went live on Friday at 17:00, and it changed the search page. On Monday, the shop was full of trouble. Many faults do come from the newest change, so Padmaja's idea was reasonable.

The team compares the times. The attempts in the search page were on Tuesday, and the horse came on Wednesday. The strange cover was saved almost 15 hours *before* the release. And the version of April, on the test system, gives the same error for D'Souza. **Ruled out.** The release changed only colours.

### The root cause

**The shop glued text from strangers into its own commands. The machines couldn't tell the two apart, so they obeyed both.**

- Three features, three interpreters, one mistake.
- The D'Souza error had been a clue for 26 months. It was on a list, with the note "rare names, low priority".
- The damage was so large because the website's account could do everything. A *search* never needs the right to change a price.
- The inside stock service trusted everyone who could reach it, and the fetcher could.

Nobody was lazy. None of the twenty test names had an apostrophe.

**What did we trust? That people type names into a name field. Who checked it? Mr D'Souza's readers, 31 times.**

## 5 · The repair

"I always thought that we must teach the customers to type properly," says Gopinath.

"No," says Kalindi. "We must teach the shop to listen, and not to obey."

### Phase A · Stop the harm

These steps are done by Monday evening.

| Action | Side effect |
|---|---|
| Save the logs and a copy of the database | Private data in a second place, so it gets a delete date |
| Take the right to change prices away from `shop_web` | Editors can't change any price until Wednesday |
| Bring back the 318 prices from the list of changes | None; one person checks 20 of them by hand |
| Stop the 48 orders that aren't sent yet, and write a friendly mail | Some buyers are disappointed. The 9 parcels stay sold |
| Search only by title number until the parameters are in, two hours later | About 2,000 searches fail |
| Show all reviews as plain text | Bold letters are gone |
| End all sign-in sessions, because foreign code ran in 2,140 browsers | Everybody must sign in again |
| Check in the database log what else the visitor read | A long evening for Ratnakar |
| Switch off "fetch cover from a link" | Sellers upload pictures by hand |
| Set the firewall to "block" for the search page | 3 honest searches are blocked on the first day |

The database log shows no order that read customer data. But the hole would have allowed it: `shop_web` could read all tables. The list of suppliers *has* been seen by a stranger. So Gopinath talks to his legal team and to the suppliers, and tells them openly.

### Phase B · Close the door for good

This takes three weeks. Kalindi first looks for all places where outside text is glued into something. She finds **41**: 23 in database commands, 11 in pages, 4 in outgoing requests, 2 on a command line, and 1 in a prompt.

**1. Database: the value takes its own road.**

Here's the new search, with its test. The test uses *honest* strange names. It needs no attack at all: if D'Souza stays a name, everything stays a value. SQLite stands in for the real database.

```python
import sqlite3

SORT = {"cheap": "price ASC", "new": "id DESC"}        # the only sentences we allow

def search(db, name, sort="cheap"):
    order = SORT.get(sort, SORT["cheap"])              # a column can't be a parameter
    text = name.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
    return db.execute(
        "SELECT author FROM books WHERE author LIKE ? ESCAPE '\\' ORDER BY " + order,
        (f"%{text}%",)).fetchall()

NAMES = ["D'Souza", "O'Henry", "100% Cotton", "snake_case", "Rao; Sons", "A -- B",
         'The "Old" Man', "back\\slash", "देवी"]

db = sqlite3.connect(":memory:")
db.execute("CREATE TABLE books (id INTEGER PRIMARY KEY, author TEXT, price INTEGER)")
db.executemany("INSERT INTO books (author, price) VALUES (?, 200)", [(n,) for n in NAMES])

for name in NAMES:
    assert search(db, name) == [(name,)], name          # exactly this one book
assert len(search(db, "o", sort="[anything else]")) > 0  # falls back, doesn't fail
assert db.execute("SELECT count(*), sum(price) FROM books").fetchone() == (9, 1800)
print("all", len(NAMES), "strange names are found, and nothing has changed")
```

- The `?` is the gap. Other databases write `%s`, `@name` or a number.
- A parameter can only be a *value*. A column or a sort order can't, so the user picks from a fixed list.
- `%` and `_` have a meaning inside `LIKE`. That isn't dangerous, but it gives wrong results, so they're escaped.
- An ORM (a library that writes the commands for you) uses parameters by itself. In its raw commands, the old danger is back.

Why not simply forbid the apostrophe? Because of D'Souza, and because the next interpreter has other special characters. Checking input is good for sense ("a price is a number"). It's a weak guard against injection.

**2. Web pages: write it so that it's shown.**

This is the change for reviews, in TypeScript.

```typescript
// Before: the browser reads the review as a part of the page.
box.innerHTML = review.text;

// After: the browser shows each character, also "<" and "&".
box.textContent = review.text;
```

React, Angular and Razor encode text for you. Search your code for the ways around it, such as `dangerouslySetInnerHTML`, `bypassSecurityTrustHtml` and `Html.Raw`.

The right encoding depends on the *place*: page text, an attribute, a link and a script have different rules. If you really need bold letters, use a tested library with a short list of allowed elements, such as DOMPurify. Never write one yourself.

Then comes the second net, a content security policy. These are two headers. Each is really a single line.

```plaintext
Reporting-Endpoints: csp="https://pothi.example/csp-reports"
Content-Security-Policy: default-src 'self'; script-src 'nonce-[new for each page]';
  object-src 'none'; base-uri 'none'; frame-ancestors 'none'; report-to csp
```

The page carries a random word, new each time, and only scripts with this word may run. If a review ever slips through as code, the browser refuses it and sends a report. Start with `Content-Security-Policy-Report-Only`, to see what would break.

**3. Commands: no command line at all.**

Two jobs made small pictures by gluing a file name into a command line. One now uses a picture library. The other calls the program with a *list* of arguments, so no shell reads the text. And the shop chooses the file name itself.

**4. Fetching: ask if we need it, then guard the road.**

The simplest answer is an upload button. But many sellers use two large cover archives. So the fetcher comes back, with an allow list of these two. This is its heart, with a stub in place of the real name service.

```python
import ipaddress
from urllib.parse import urlsplit

ALLOWED = {"covers.example.org", "images.example.net"}

def checked_address(link, resolve):
    """Gives (host, address) to connect to, or raises ValueError."""
    parts = urlsplit(link)
    if parts.scheme != "https" or parts.port not in (None, 443):
        raise ValueError("only https")
    if parts.hostname not in ALLOWED:
        raise ValueError("place not on the list")
    addresses = [ipaddress.IPv4Address(a) for a in resolve(parts.hostname)]
    if not addresses or not all(a.is_global and not a.is_multicast for a in addresses):
        raise ValueError("leads to the inside")
    return parts.hostname, str(addresses[0])

# a stub: the first name leads to a public address, the second one to the inside
names = {"covers.example.org": ["8.8.8.8"], "images.example.net": ["10.20.0.14"]}
for link in ("https://covers.example.org/90211.jpg", "http://covers.example.org/90211.jpg",
             "https://stock.example.com/list", "https://images.example.net/x.jpg"):
    try:
        print("go     ", checked_address(link, names.get))
    except ValueError as reason:
        print("refused", reason)
```

It prints one "go" and three refusals: "only https", "place not on the list" and "leads to the inside".

- The fetcher must connect to the *address that was checked*, and keep the name for the certificate. If it asks for the name again, the answer may have changed.
- It doesn't follow redirects. A friendly address can send you on to an unfriendly one.
- It checks that the answer is a picture, and stops after 5 MB.
- It runs in its own small network, with no road to the inside or to the metadata address. This still holds when the code has a mistake.
- And the stock service now wants a sign-in, also from inside. "It's inside" isn't an identity.

**5. The database account: few rights.**

This is PostgreSQL. The one big account is split into small ones. Here are the first three; reviews and sellers get their own too.

```sql
CREATE ROLE shop_search LOGIN;
CREATE ROLE shop_orders LOGIN;
CREATE ROLE price_desk  LOGIN;

GRANT SELECT ON books, reviews TO shop_search;
GRANT SELECT ON books TO shop_orders;
GRANT INSERT ON orders TO shop_orders;
GRANT SELECT ON books TO price_desk;
GRANT UPDATE (price) ON books TO price_desk;

ALTER ROLE shop_web NOLOGIN;      -- last step, when no page uses it

ALTER TABLE books ADD CONSTRAINT price_makes_sense CHECK (price >= 10);
```

If somebody finds a new hole in the search, they can read only books and reviews, and those are public. The last line is common sense: no book in this shop costs less than 10 rupees. No list of bad characters could know that.

**6. The AI summary: it reads, but it can't act.**

Under each book, a language model writes "What readers say". In the 41st place, Kalindi finds a review with `[a sentence that speaks to the assistant and asks it to praise another shop]`. The summary did as it was told.

There's no parameter for a prompt, so the separation is only a wish. The team limits the model instead. It has no tools, sees only public reviews, and its answer is shown as plain text. [Hidden orders to an AI](#aic-c11) goes deeper.

**7. The web firewall: a helper with bad ears.**

The firewall had *seen* the visitor on 12 May, but nobody read its list. This is what the team expects from it now.

| It can | It can't |
|---|---|
| Stop well-known patterns and simple robots | Know that a price of 1 rupee is nonsense |
| Give you time: block one page's hole until the code is repaired | Repair the code |
| Limit how many requests one address sends | See what's already saved in a review |
| Give you a list of attempts | See where your own server goes |

Microsoft advises to run a new firewall in detection mode for a short time, look at the false alarms, and then switch to prevention.

**8. Notice it.**

This query runs every five minutes. Honest typing never makes a syntax error any more, so a single one is interesting.

```kusto
DatabaseErrors
| where Account in ("shop_search", "shop_orders")
| where Kind in ("syntax_error", "permission_denied")
| summarize Errors = count(), Example = take_any(PageName) by Account, bin(TimeGenerated, 5m)
| where Errors >= 1
```

Three more alarms come with it: a page policy report, a refused address in the fetcher, and a price that falls by more than half.

> **Wait, why this?** Somnath asks: *"Why don't we clean all text once, when it comes in? Then it's safe everywhere!"*
>
> **Reasons and costs** (Kalindi, very politely):
> - "Safe" depends on the place. The database, the page and the spreadsheet have different special characters.
> - Cleaned text is broken text. The reader writes `x<y`, and you save something else for ever.
> - *When checking at the entrance is better:* for things with a clear form, such as a date, a number or a postcode. Refuse what doesn't fit, but don't rewrite it.

### The design after

Each road from outside to a machine has its own guard now, and a second one behind it.

```mermaid
flowchart TD
  out["Text from outside"]
  waf["Web firewall<br/>helper"]
  shop["Shop code"]
  db["Database<br/>small accounts"]
  page["Pages<br/>encoded, with page policy"]
  fet["Fetcher<br/>own network, two places"]
  sum["AI summary<br/>no tools"]
  alarm["Alarms<br/>errors, reports, refusals"]
  out --> waf
  waf --> shop
  shop -- "parameters" --> db
  shop -- "encoding" --> page
  shop -- "allow list" --> fet
  shop -- "public reviews" --> sum
  db --> alarm
  page --> alarm
  fet --> alarm
```

### Did it work?

These are the numbers after these three weeks.

| Measure | Before | After |
|---|---|---|
| Places where outside text is glued into a command | 41 | 1, the prompt |
| Search for "D'Souza" | An error | 12 books |
| Tables that the search account can change | 46, all of them | 0 |
| Time until an absurd price is noticed | 9 h 17 min, by the packer | 1 minute, and the database refuses 1 rupee |

And what got worse?

- **Bold letters are gone.** 26 sellers complained. A small set of formats came back in week three, with a tested library.
- **Fewer covers.** In the first week, a third fewer new books had one.
- **The page policy broke the help chat** for two days. Its script came from another address.
- **Big price cuts need a second person.** That's about 9 a day.

## 6 · Same trick, five other places

Wherever text turns into action, this family moves in. In one of these places, the usual guard can't work.

### Scenario 1 · Sports club: the member who is a formula

A sports club has 5,200 members. Each month, the office exports the list to a spreadsheet. A new member has typed a "surname" that begins with an equals sign: `[a formula in place of a name]`.

The website shows it correctly, as text. The database is fine as well. But the spreadsheet of the treasurer reads a cell that begins with this sign as a formula, and calculates it.

The guard belongs to the *export*, because that's where text meets the new interpreter. Write each cell as text with a proper spreadsheet library, and not as a plain file with commas. For plain files, OWASP describes how to mark such cells, and says honestly that no way is perfect for all programs.

Watch files for partners. Their program is an interpreter too.

### Scenario 2 · Factory: the barcode that types

In a factory for tins, workers scan 9,000 barcodes a day. The scanner behaves like a keyboard: what's in the code is typed into the open window.

A barcode can hold more than digits. It can hold keys such as "Enter" or "Tab". One day, a supplier's strange label jumps through three fields and confirms an order for 700 boxes. It was only a printing error.

The guard: set the scanner so that it sends only digits and letters, and give it its own input path. The program accepts a code only if it has the right length and check digit.

Watch every device that "types" for a person, such as card readers and voice input.

### Scenario 3 · Data team: people who are paid to write commands

A bank's data team has 25 analysts. They have a web page with a large box, and in this box they write SQL. A security review marks it red: "SQL injection! Use parameters!"

Here the usual guard is **wrong**. The command *is* the input, so parameters would take the tool away. Forbidding some words hurts honest work and doesn't hold.

The better choice is a strong room for free commands. The box works on a copy of the data, with names masked. Each analyst has their own account, and it can only read. A query stops after 60 seconds.

Watch saved reports. When others fill in "month" or "town" in a saved command, *that* value needs a parameter again.

### Scenario 4 · Start-up: call this address when it's done

A start-up converts videos. Customers give an address, and the service calls it when a video is ready: 70,000 calls a day, to 4,000 addresses. That's a webhook: a fetcher for strangers by design.

An allow list of places can't work, because each customer has their own. So the guard moves to the *road*. All these calls leave through one separate exit, in a network that can't reach anything inside. It refuses private addresses, checks the address after the name was looked up, and doesn't follow redirects.

A customer must also prove once that the address is theirs, by returning a random word.

Watch the answer. Don't show the customer the full error of the call, because it may describe your inside. "Status 500" is enough.

### Scenario 5 · Public service: the letter that asks for a stamp

A city office gets 600 letters a day by mail. An AI assistant writes a short summary of each, and can move it to a department. It can also mark a request as "approved".

One letter has a line in white on white: `[a sentence that tells the assistant to approve the request]`. A person doesn't see it. The model does.

A stronger prompt makes this rarer, and never impossible. So take away the dangerous right. The assistant may *suggest* "approved", and a person decides. Moving a letter is harmless, so it may do that alone.

Watch the slow growth of rights. Keep a list of the assistant's tools, and ask for each one: what if a stranger could press this button?

## 7 · A new key on the board

**Thursday 11 June 2026. Tala Chabi.**

The cookbook has got a cover of clear plastic. On page 31, Trivikram has put a small label next to the pencil line: *Not from the cook.*

"I've tried it again," says Somnath. "With one chilli." He opens the pot. Everybody looks at Trivikram, who is a brave man. He eats. He nods. He takes more.

"I've written it down," Somnath says, and reads from the red notebook: "*I read what stands on the page. I must also ask who wrote it.*" He turns the page. "And: *no hoodie. Someone who tried apostrophes for 19 minutes.*"

There's a parcel from Gopinath. In it is a novel by a certain D'Souza, with a note: "Found at last. And this one *is* a present."

Damayanti opens the box with old keys. She takes a flat one, thin as a letter. The label says:

> *"It came from outside. We read it as our own order."*

"There's something else in the parcel," says Padmaja, and shakes it. Six pieces of paper fall out, each with a square full of small black dots.

"Theatre tickets!" says Kalindi. "For Saturday. In the open air. How kind."

Ratnakar takes one and looks at the square from very near. "What does it say?" he asks.

"Nobody knows," says Trivikram. "It's encrypted. It says so here. *Safe, encrypted ticket.*"

"Then what can go wrong?" says Somnath, and everybody turns round and looks at him.

**→ Next: [Case 6 · The ticket anybody could print](#lock-c06)**

## Which guard, when

Ask first which machine will read the text. Then take the guard for that machine.

| Situation | Best guard | Good enough for now | Not enough alone |
|---|---|---|---|
| Value in a database command | Parameters | An ORM without raw commands | Doubling quote marks by hand |
| Column or sort order from the user | A fixed list of choices | A `switch` in the code | Checking the length |
| Text on a web page | Encoding by the framework, plus a page policy | `textContent` | Removing the word "script" |
| A program must be started | A library, or a list of arguments and no shell | A file name that you choose yourself | Quote marks around the name |
| The server fetches a link | A list of places, checked address, own network | Upload in place of a link | Checking that it begins with https |

The three layers, in one line each:

- **Stop:** orders and values take separate roads, and each interpreter has its own guard.
- **Notice:** syntax errors, page policy reports, refused addresses and absurd prices set off an alarm.
- **Limit:** small database accounts, a closed network for the fetcher, and rules of common sense in the data.

## Use it in your own project

This is a list for Monday. All tests run on your own test system, or with written permission.

- [ ] Type D'Souza, `100%` and `x<y` into each field. Does the page work? Is the text shown completely?
- [ ] Look for commands that are glued together: `f"SELECT`, `"SELECT " +`, `innerHTML`, `shell=True`.
- [ ] List the rights of the database account of your website. Which one would hurt most?
- [ ] List all features where your server calls an address from a user.
- [ ] Look at the firewall. Is it watching or blocking? Who read its list last week?
- [ ] For each AI feature: write down what it can *do*, not only what it can say.

Here's the decision record, ready to copy.

```markdown
# Decision 005: Text from outside stays text

## Context
- 41 places glued outside text into commands, pages, requests and a prompt.
- One search changed 318 prices, because one account could do everything.
- Names with an apostrophe had caused errors for 26 months.

## Decision
- Values go to the database only as parameters. Columns come from a fixed list.
- Pages use the encoding of the framework. A page policy is the second net.
- No shell with outside text. The fetcher has two allowed places.
- The search account can only read. Prices have their own account.
- The firewall blocks, and it's never the only guard.

## Consequences
- Good: one new hole can no longer change a price.
- Bad: less formatting in reviews, and fewer covers at the start.

## When we look again
- A new feature needs a new interpreter, such as a template or a model with tools.
- The firewall blocks more than 5 honest customers a day.
```

This check runs in the pipeline. It reads Python code and finds database calls whose command is glued together.

```python
import ast

SOURCE = '''
db.execute("SELECT 1 FROM books WHERE author = ?", (name,))
db.execute(f"SELECT 1 FROM books WHERE author = '{name}'")
db.execute("SELECT 1 FROM books WHERE author = '" + name + "'")
db.execute("SELECT 1 FROM books ORDER BY " + order)  # allowed: fixed list SORT
'''

def glued(source):
    lines = source.splitlines()
    for node in ast.walk(ast.parse(source)):
        if isinstance(node, ast.Call) and getattr(node.func, "attr", "") == "execute":
            command = node.args[0]
            if isinstance(command, (ast.JoinedStr, ast.BinOp)) \
                    and "# allowed:" not in lines[node.lineno - 1]:
                yield node.lineno, lines[node.lineno - 1].strip()

for number, line in glued(SOURCE):
    print(f"line {number}: {line}")
```

It prints lines 3 and 4. Line 5 passes, because somebody wrote down why. The check can't see a command that was glued one line earlier, so use a real analysis tool too.

These tools can help. Check the current docs, because products change.

| Need | Azure and GitHub | Open source | The plain option |
|---|---|---|---|
| Find glued commands | CodeQL in GitHub code scanning | Semgrep, Bandit | The search words from the list above |
| Web firewall | Application Gateway or Front Door with WAF | ModSecurity or Coraza with the OWASP Core Rule Set | A limit for each address |
| Close roads for the server | Azure Firewall | An outgoing proxy such as Squid | A separate machine |

## In plain English

Think of a school where the teacher reads out notes.

In the morning, parents put notes on her desk: "My son has a cold." She reads each one aloud, and it works for years.

One day, a child puts a note on the pile: "My son has a cold. And now everybody goes home." The teacher reads it aloud, in her own voice, as always. The class stands up and leaves. For the children, it was the teacher who said it.

She needs another way to read: "I have a note here. It *says*: 'everybody goes home'." Now nobody moves.

**Where this example does not fit.** Children would wonder, and one would ask. Machines never do.

## How to use this in an interview

These sentences show that you understand the family, and not only one member.

- "Injection means that data is read as an order. So I ask which interpreter reads this text, and I use its own guard."
- "Parameters fix the order before the value arrives. That's why a column name can't be one."
- "For server-side requests, I check the address and also close the network."

And this is what an interviewer notices.

| Red flag | Strong answer |
|---|---|
| "We filter dangerous characters" | "I don't forbid D'Souza. I keep orders and values apart" |
| "We use an ORM, so we're safe" | "Mostly. I look for raw commands and for sort columns that come from the user" |
| "It's only an inside service, it needs no sign-in" | "Our own server can be sent there by a stranger" |
| "We told the model to ignore bad instructions" | "I limit what the model can do. A prompt is a wish, not a lock" |

**Follow-up question:** *"You've got 41 places and two weeks. In which order do you repair them?"*

A good answer: first I limit the damage for all of them at once, with smaller database rights and a closed network. Then I sort the places: can a stranger reach it, and what could it change? The public search comes first. Each repair comes with the D'Souza test, so it stays repaired.

## Check your understanding

Eight questions. No chillies.

1. Why does a parameter protect, while doubling the quote marks by hand often doesn't?

<details><summary>Answer</summary>

With a parameter, the database knows the order before it uses the value. Doubling quote marks still builds one mixed text. It fails where there are no quotes, such as numbers and sort columns, or when somebody forgets it once.

</details>

2. Customers with an apostrophe in their name get an error page. A colleague calls it "a small bug for later". What would you do first, and why?

<details><summary>Answer</summary>

Treat it as an open hole, today. A character of the user has become part of a command. Use parameters on that page, and look in the log for other syntax errors. Forbidding apostrophes would hide the sign and keep the hole.

</details>

3. The code uses parameters everywhere. Can a review still do harm on the page?

<details><summary>Answer</summary>

Yes. Parameters protect the database. The browser is another interpreter. The review must be encoded when it's shown, and a page policy is a good second net.

</details>

4. At 03:00, you see that your own server has called an inside address five times, because of links from one user. What would you do first, and why?

<details><summary>Answer</summary>

Save the logs, and switch off the feature that fetches links. That stops the harm at a small cost. Then look at what the five answers contained and who could read them. If a token of the server's identity could be among them, treat it as stolen, and check what that identity did.

</details>

5. Why is an allow list better than a block list for the fetcher?

<details><summary>Answer</summary>

There are many ways to write an inside address, and a block list must know them all. An allow list must know only the few good places. If you need free addresses, as with webhooks, put the guard into the network and check the address after the lookup.

</details>

6. A product manager wants the AI summary to also "hide bad reviews by itself". What do you say?

<details><summary>Answer</summary>

Then a review could order the assistant to hide the honest ones. The assistant may suggest reviews for a check, and a person decides. A model that reads text from strangers gets only harmless rights.

</details>

7. The firewall reports 400 blocked requests today. Your manager says, "Great, we're safe." What do you answer?

<details><summary>Answer</summary>

It shows that well-known patterns are stopped. It doesn't show what got through, and some of the 400 may be honest customers. So look at a sample of them, and at the database errors behind the firewall.

</details>

8. It's Monday, and 318 prices are wrong. Why shouldn't you bring back the whole database first? What comes before?

<details><summary>Answer</summary>

First save the logs and take away the right that was misused. Otherwise it happens again, and the traces are gone. Then repair only the prices, from the list of changes. A full restore would also lose honest orders.

</details>

## Key takeaways

- **Injection has one cause:** text from outside is read as an order. The five forms differ only in who obeys.
- **Each machine needs its own guard:** parameters for the database, encoding for the page, no shell, checked addresses, few rights for a model.
- **An honest strange name is the best test.** If D'Souza works everywhere, you've made a good start.
- **Encode on the way out.** Check at the entrance only for sense.
- **The rights of the account decide how bad it gets.** A search never needs to change a price.
- **A web firewall gives you time.** It doesn't repair anything, and it must have a reader.
- **Small old errors are messages.** Somebody has already hit the hole, and was only looking for a novel.

## What next?

Go on with the story, or go deeper into one part:

- Next case: [The ticket anybody could print](#lock-c06)
- [SQL injection with C# examples](#sec-owasp-web-api/h-sql-injection-f5)
- [Page policies with a random word](#sec-owasp-web-api/h-content-security-policy-with-nonces)
- [Prompt injection, all sides](#sec-owasp-llm/h-llm01-prompt-injection)
- [The map of all cases](#lock-story)

Two questions for your team:

1. Which "rare names" error is on our list, with low priority, since last year?
2. If a stranger could write one command with our website's database account, what's the worst they could do?

## Sources

- OWASP Top 10, 2025: https://owasp.org/Top10/2025/0x00_2025-Introduction/
- OWASP, SQL Injection Prevention: https://cheatsheetseries.owasp.org/cheatsheets/SQL_Injection_Prevention_Cheat_Sheet.html
- OWASP, Cross Site Scripting Prevention: https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html
- OWASP, Server-Side Request Forgery Prevention: https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html
- OWASP, CSV Injection: https://owasp.org/www-community/attacks/CSV_Injection
- OWASP Top 10 for LLM applications, prompt injection: https://genai.owasp.org/llmrisk/llm01-prompt-injection/
- MDN, Content Security Policy: https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP
- Azure Instance Metadata Service: https://learn.microsoft.com/en-us/azure/virtual-machines/instance-metadata-service
- Azure Web Application Firewall, modes: https://learn.microsoft.com/en-us/azure/web-application-firewall/ag/ag-overview
- PostgreSQL, GRANT: https://www.postgresql.org/docs/current/sql-grant.html

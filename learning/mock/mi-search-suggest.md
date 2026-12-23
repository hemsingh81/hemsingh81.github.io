---
title: Eight suggestions after two letters
topic: System design
level: Senior
minutes: 25
interviewer: Anjali
role: Senior developer
read: sd-caching, sd-data-pipelines
summary: The small list under the search box. How it gets fast, how it stays fresh, and why it can lie to you.
---

## Intro

Hello, I am Anjali, a senior developer. We design the small list that appears under a search box while you type. Everybody uses it, and nobody thinks about it until it is slow or shows something embarrassing. Let us start with the simplest version and see where it breaks.

## Q1 · A user of our book shop quickly types the word "garden". Our server gets six requests, and each one searches through two million titles. Where do you begin, in the app or on the server?

seconds: 90

### Points

- Begins in the app: fewer requests is the cheapest gain
- Waits a short moment after the last key
- Starts only after two letters
- The server must not search titles at all, it looks up a ready list
- Short beginnings are few, so they can be cached near the user
- Says a time target for the full way, like 100 milliseconds

### Good answer

I begin in the app, because a request that is never sent costs nothing. The app waits about 150 milliseconds after the last key, and it sends nothing for the first letter. So "garden" makes one or two requests, not six.

Then the server. It should not search two million titles while a person types. We prepare the answer before. For each beginning, like "ga" or "gar", we store a ready list of the best suggestions. The request is then only one lookup by key.

The nice part is that people type the same beginnings all the time. There are only 676 combinations of two English letters. These answers can be cached in the CDN or even in the app for some minutes. So the most frequent requests never reach us.

After this short wait, my target is about 100 milliseconds from the request to the list. For a small shop with five thousand titles, I would skip all this and search directly.

### Many people say

"I use Elasticsearch, it is fast." It may be a part of the answer, but the app still sends six requests for one word, and five of them are waste. A stronger engine makes the waste faster. It does not remove it.

### Follow-up

A colleague says: "A database index can find all titles that begin with 'ga'. So why do we need a prepared list?"

### Follow-up answer

The index finds them quickly, but maybe there are thirty thousand. The user sees only eight, and they should be the best eight. So the database must read all of them and sort by popularity, on each request. The shorter the text, the more work. With a prepared list, the sorting is already done.

## Q2 · For the letters "sh" we know forty thousand possible suggestions, and we show eight. A developer says: "Take the eight that people search most." What is missing in this rule?

seconds: 120

### Points

- A frequent search that finds nothing is a bad suggestion
- Counts searches that ended in a click or an order
- New searches must count more than old ones
- Eight forms of the same word waste the list
- Does the ranking before, not during the request
- Adds personal order only at the end, for a few candidates

### Good answer

It is a good start, but three things are missing.

First, success. Suppose many people search for "shoe rack", and we don't sell one. The rule would push even more people to an empty page. So I count searches after which somebody clicked or bought something.

Second, time. "School bag" was searched very often in June. In December it should go down. So a search from yesterday counts more than one from last spring.

Third, variety. If the list shows "shirt", "shirts", "shirt men" and "men shirt", I waste eight places on one wish. I join forms that lead to nearly the same results, and I show different ideas.

All of this is calculated before, for example every night, and saved as a ready list with maybe thirty candidates. During the request I only do a light last step: if this user looks at children's clothes often, "shoes for children" moves up. Sorting thirty things is quick. Sorting forty thousand for each key press is not.

### Many people say

"The model should learn it by itself from the clicks." Clicks help, but this skips the decision what a good suggestion is. If we train only on clicks, we can get eight attractive lines that lead to nothing. First define success, then choose the method.

### Follow-up

Your personal step makes the answers different for each user. What did we lose?

### Follow-up answer

The shared cache. A list that is the same for all can sit in the CDN, a personal list can't. So I send the common thirty candidates from the cache, and the app on the phone brings them into a personal order with data that it already has. Private data stays there too.

## Q3 · A customer types "shmapoo", and our list is empty. A developer wants to allow two wrong letters for every word. What do you think?

seconds: 120

### Points

- For short words, two wrong letters match far too many words
- The allowed mistakes depend on the length of the word
- Exact matches always come first
- Tries the mistake search only when there are few exact results
- Learns from users who correct themselves within seconds

### Good answer

For "shmapoo" it helps. For short words it destroys the list. Take "cat" and change two letters. You get "car", "hat", "bag", "can", "cup". A very large part of all short words fits, so the suggestions look random.

So the number of allowed mistakes must grow with the length. Up to two letters, none. From three to five letters, one. For longer words, two. Many search engines have such an automatic setting.

Then the order. An exact match always comes first. I start the search with mistakes only when the exact search gives fewer than, say, three results. It is more expensive, and most people type correctly.

But my favourite source is the users. Somebody types "shmapoo", gets nothing, and four seconds later types "shampoo" and buys. If two hundred people do the same, we have a perfect correction, and it costs one lookup. This also finds mistakes that no letter rule finds, for example a brand name that people write as they hear it.

### Many people say

"Two wrong letters is a good standard, and we can change it later." The developer tested it with long words only. With short words, the good results drown between wrong ones, and it hits all the users who made no mistake at all.

### Follow-up

Many of our customers write Hindi words with English letters: "sabun", "saabun", "saboon". All mean soap. Does your rule help?

### Follow-up answer

Only a little. These are not typing mistakes, they are different spellings of one sound. I bring words to a common sound form, so all three get the same key. And I add a list from our logs that connects "sabun" with soap products. The log shows what people really write, so I would start there.

## Q4 · Ten in the evening. An unknown player wins the big match, and everybody types the name. Our list is built once a night, so it doesn't know this name. How do you bring in fresh names without also bringing in rubbish?

seconds: 150

### Points

- Keeps the big nightly list and adds a small fresh one
- Joins the two when the user asks
- Counts different people, not the number of searches
- Compares with the normal level of this word
- Checks a block list before anything appears
- A text from very few people never appears, it can be private

### Good answer

I don't rebuild the big list. I put a small one next to it. A stream counts the searches of the last fifteen minutes, and every minute it writes a list of names that grow fast. When a user types, we join both lists.

Now the rubbish. First, I count different people, not searches. One script can search a word ten thousand times, but it is still one user.

Second, I compare with the normal level. "Weather" is always high, so it is not news. A name that goes from two people to three thousand is.

Third, every new text goes through a block list for bad words before it is shown.

One more danger: people type private things into search boxes, like phone numbers. If one of these appears as a suggestion for others, we have a data leak. So a text needs a minimum number of different people, for example fifty, before anybody else can see it.

### Many people say

"Just build the list every five minutes." It costs much more, and it brings the rubbish faster too. The speed was only half of the question. With fresh data there is no quiet night to check it, so the checks must be stronger, not only quicker.

### Follow-up

At eleven o'clock, an insult about our own company is in the list. You want it gone in one minute. What must already exist?

### Follow-up answer

A stop list that is checked at the last moment, when the answer goes out, and not only when the list is built. One person on duty can add a word there. And the caches need a short life, about a minute, or the insult stays in the CDN. All this must be tested on a quiet day.

## Q5 · Each click on a suggestion moves it up. After a year, our list hardly changes any more, and the top places get nearly all clicks. The team says: "This proves that our ranking is perfect." Does it?

seconds: 120

### Points

- No, people click the first line because it is first
- The list creates the clicks that it then counts
- New products have no chance to be seen
- Compares clicks with what is normal for this place
- Gives a small part of the views to new suggestions
- Checks success after the click, like an order

### Good answer

No. It may only prove that people click what we put on top.

The first line gets many clicks because it is first. These clicks keep it first. So the list feeds itself. A new product, perhaps a better one, is at place thirty. Nobody sees it, so nobody clicks it, so it stays at thirty. A list that never changes is not a sign of quality. For me it is a warning.

I would do three things. I compare each click with what is normal for this place. Suppose place one normally gets thirty percent of the clicks. A suggestion with twenty percent there is weak, though its number looks big. One with eight percent at place six, where three is normal, is strong.

Then I keep one of the eight places for candidates that have little data.

And I look after the click. Did the person buy, or come back after five seconds and type again? A click followed by a new search is a complaint, not a success.

### Many people say

"Yes, millions of clicks can't be wrong." The number is large, but the clicks are not free votes. People could only choose from what we showed them, in the order that we chose. More data of this kind makes us more sure, not more right.

### Follow-up

The sales head doesn't like the free place for unknown products. They say that it costs money. How do you convince them?

### Follow-up answer

I offer a small test. Five percent of the users get the list with the free place for four weeks. Then we compare orders, not clicks. I also show them one product that became successful only after an advertisement, because our list never showed it. If the test brings nothing, I remove it. That is a fair deal.

## Tips

- Begin with what the user feels: the list must be there before the next letter.
- Say which work you do before the request and which during it. That is the heart of this design.
- Mention private and bad words without being asked. It shows that you ran such a thing for real people.

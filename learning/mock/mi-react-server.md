---
title: What runs where, and who may see it
topic: Frontend
level: Senior
minutes: 25
interviewer: Karan
role: Frontend developer
read: react-server-components, react-security
summary: Choose how to render a page, repair jumping times, stream slow parts, and never cache a private page.
---

## Intro

Hello, I am Karan. Since React also runs on the server, a frontend developer makes decisions that were backend decisions before. I would like to talk about five of them. If something depends on the version of a framework, just say so.

## Q1 · We build three things: public recipe pages, a page "My orders", and an internal dashboard behind a login. Would you render all three in the same way?

seconds: 120

### Points

- No, it asks who sees the page and how fresh it must be
- Recipes: HTML made before, shared by everybody through a CDN
- My orders: made for each request, never in a shared cache
- Dashboard: rendering in the browser is fine
- One team may still choose one framework for all three

### Good answer

No. I ask two questions: is the page the same for everybody, and must a search engine or a weak phone read it quickly?

The recipe page is the same for all and changes rarely. I make the HTML once, put it in the CDN, and make it new when somebody changes the recipe. It is fast, and link previews work.

"My orders" is different for each person. I render it on the server for each request, so the user sees real content quickly. It must never go into a shared cache.

The dashboard is behind a login. No search engine needs it, and people keep it open all day. There, a normal app in the browser is enough. The server only sends files, and that is simple to run. Rendering on the server would add work and bring little.

The honest price: three ways mean more to understand. A small team may use one framework for all, and choose the way for each page inside it.

### Many people say

"Server-side rendering for everything, because it is faster and better for SEO." SEO means being found by search engines, and the dashboard is hidden from them anyway. Also, the server must now work for each page view, and somebody must run it at night.

### Follow-up

Now every recipe page should show a heart if this user has saved the recipe. Is your CDN idea dead?

### Follow-up answer

No. The recipe stays the same for everybody, and it stays in the CDN. Only the heart is personal. So the shared page has a small empty place, and the heart comes in a second, private request. Or the framework joins a fixed part and a live part for us. The personal answer itself is never cached for others.

## Q2 · Our train page shows the departure time. The server HTML is right for a moment, then all times jump by some hours, and the console shows a hydration error. What happened, and what is the real repair?

seconds: 120

### Points

- Server and browser made different text from the same time
- The server uses another time zone or language setting
- React sees the difference and draws this part again
- The real repair: show the time zone of the station, on both sides
- Hiding the warning does not repair the time

### Good answer

The server and the browser wrote different text. The server often runs in UTC, and it made 08:30. The browser used the time zone of the phone and made 14:00. During hydration, React connects the page to the HTML. It sees another text, reports an error, and draws this part again in the browser.

Now I would stop and ask: which time is right? For a train, it is neither the server's time nor the phone's time. It is the local time of the station. If I sit in Dubai and look at a train in Delhi, I need the time in Delhi. So I format with the time zone of the station and a fixed language, on both sides. Then both texts are equal, and the page is also correct for the traveller.

The other case is "sent five minutes ago". This depends on now, so it is always a little different. There I send the exact time, and change it to "five minutes ago" in the browser, after hydration.

### Many people say

"There is a React setting to suppress this warning, I would use it." It hides the message only. React then leaves the server text on the page, so the time can stay wrong, and now without any sign.

### Follow-up

The times are repaired. But a few users still produce hydration errors, and we can't repeat them. What could it be?

### Follow-up answer

Something may change the HTML before React starts. Often it is a browser extension, for example a translator. It can also be a proxy or a script from marketing. Another reason is HTML that isn't valid, because the browser repairs it silently. I group the errors by browser and page. If they are spread over all pages, I suspect extensions.

## Q3 · Our product page waits for a slow review service. Users see an empty page for three seconds. A colleague says, "With streaming, it is solved." What does streaming solve here, and what does it not?

seconds: 120

### Points

- The page is sent in parts, so the product appears at once
- The reviews get a Suspense boundary with a placeholder and come later
- The slow service is still slow, only the waiting is better
- The status code is already sent and can't change later
- The placeholder needs the right size, or the page jumps

### Good answer

It solves the empty page. The server sends the head, the product and the price at once. Around the reviews I put a Suspense boundary, a kind of border, with a placeholder. When the reviews are ready, the server sends them in the same response, and React puts them in the right place.

But the reviews still need three seconds. So I also look at the service, and I give the call a time limit.

There are two traps. The first one is the status code. When the first part is sent, the code 200 is sent too. If a later part finds an error, I can't change it to 404 any more. So I check the important things, like "does this product exist?", before the first boundary.

The second is the size. If the placeholder is small and the reviews are tall, everything below jumps.

And the price must not come late. What people need for their decision belongs to the first part.

### Many people say

"Yes, streaming makes the page faster." It makes the first part visible earlier. The last part comes at the same time as before. If the reviews were the thing people came for, they would feel no difference.

### Follow-up

Search engines now list pages of products that we deleted long ago. The page says "not found", but it stays in the list. How is this connected?

### Follow-up answer

The page probably starts streaming before we know that the product is gone. So the text says "not found", but the status code is 200, and that means "all fine". I load the product before the first part is sent, and answer with a real 404. Some frameworks also add a "don't list this page" mark, but I want the right code.

## Q4 · Monday morning. Geeta opens "My account" and sees the name and address of another customer. On Sunday we turned on caching to make pages faster. What do you do first, and what was the mistake?

seconds: 180

### Points

- Turns the caching off now and clears all cache levels
- Reports it as a data protection case, not only as a bug
- Finds out which pages and which customers were affected
- The mistake: a personal page was stored under a shared key
- Private is the default, and only listed pages may be cached

### Good answer

First I stop it. I turn off the Sunday change and clear the caches, all of them: the CDN, and also the cache inside the framework or the server. People often clear one and forget the other.

At the same time I inform the security and privacy people, because a stranger saw personal data. They decide who must be told. From the logs, we find out which pages and customers were affected since Sunday.

The mistake was the key. The first customer opened the address "my account", the CDN stored the answer, and everybody with the same address got it. The CDN doesn't know who is logged in.

One more danger: if the stored answer also had a login cookie, Geeta could even get the session of the other customer. So I check this, and if it is possible, I end all sessions.

For the future, the default is "private, don't store". Only pages on a short list may be cached, and a test checks this list.

### Many people say

"I add the user id to the cache key." This repairs one page, but it is not the first step. The wrong pages are still served now. And tomorrow the next developer forgets the id on another page.

### Follow-up

The boss asks, "How can a test make sure that this never happens again?" What do you build?

### Follow-up answer

A test logs in as user one and opens each personal page. Then it does the same as user two, through the real CDN of the test system. No answer may contain data of user one. It also checks that these answers have the header "private, no-store". And it fails for each new page that is on neither list.

## Q5 · A developer says, "This server action only gets called from our admin page, and the page checks the role. So the action is safe." Do you agree?

seconds: 120

### Points

- No, a server action is an address that anybody can call
- A check on the page protects only the page
- Checks login and rights inside the action, every time
- Checks the input too, also ids and hidden fields
- Returns only the few fields that the screen needs

### Good answer

No. It looks like a normal function call, and this is the trap. In reality, the browser sends an HTTP request to our server. Anybody can send such a request, without opening our admin page. So the check on the page protects the page, not the action.

I see each server action as a public endpoint. Inside, I always do the same steps. Who is this user? May this user do this, with exactly this record? Is the input valid? Only then the work starts. For an admin action, I also write a log entry.

TypeScript doesn't help here. The type says that a number comes in, but at run time anything can come. So I check the input with a schema.

The way back matters too. If I return the full user object, all its fields go to the browser, also the ones that the screen doesn't show. I return only what is needed.

So that nobody forgets it, we have one small wrapper with the login and role check.

### Many people say

"Yes, normal users don't even see the button." A hidden button is comfort, not protection. The request behind it can still be sent. The same mistake was made with normal web APIs for many years, and here it only looks more harmless.

### Follow-up

The form of this action also sends the discount in a hidden field, so the server doesn't need to calculate it again. What do you say?

### Follow-up answer

A hidden field is only hidden from the eye. The user can change it before sending. So the server never trusts it for money or rights. It takes the order id, loads the order and calculates the discount again. If the screen showed another discount, the user gets a clear message before anything is saved.

## Tips

- For each page, say first who may see it. Then choose how to render and cache it.
- Call a server action an endpoint. The right questions follow from this word.
- When you clear a cache, name every level. There is often one more than people think.

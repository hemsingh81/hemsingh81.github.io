---
title: APIs that other teams like to use
topic: Architecture
level: Senior
minutes: 25
interviewer: Vivek
role: Integration developer
read: arch-gateway-bff, dp-gateway-bff, services-gateways, sa-m04
summary: Design a clear REST API, change it safely, and place the gateway and the BFF correctly.
---

## Intro

Hi, I am Vivek. I connect our systems with many partners, so I use a lot of APIs, good ones and bad ones. Let us design some things together. You can think aloud, that helps me to follow you.

## Q1 · A partner wants to create and track orders in our system. You have an empty page. How do you begin the API?

seconds: 120

### Points

- Starts with what the partner wants to do
- Uses nouns for resources, such as orders and shipments
- Uses HTTP methods with their normal meaning
- Writes the contract first and shows it to the partner
- Doesn't copy the database tables into the API
- Plans sign-in, limits and errors from the start

### Good answer

I begin with the partner, not with our tables. What do they do every day? They create an order, look at its state, and sometimes cancel it. From this I get the resources. I have "orders", and each order has "shipments". The addresses are nouns, and the HTTP methods say the action. POST creates an order, GET reads it, and PATCH changes a part of it. For cancel, I create a cancellation under the order, because it has its own rules and a reason. Then I write the contract as an OpenAPI file, before any code. The partner can read it, and can even test against a mock, which is a pretended server. If a name is not clear, a change costs five minutes now, and months later. I don't show our database columns, because then we can never change the database. In the same first version, I decide how partners sign in, how many calls they can make, and how an error looks. These are hard to add later.

### Many people say
"I make one endpoint for each table, with GET, POST, PUT and DELETE." It's quick to build and looks tidy. But now the partner must know which three calls make one order, and in which sequence. Our rules move into their code. If their second call fails, we have half an order.

### Follow-up

Is the PUT method just another way to update, the same as PATCH?

### Follow-up answer

Not the same. PUT replaces the complete resource, so a field that I don't send is gone or set to its default. PATCH changes only what I send. PUT is idempotent, so sending it twice gives the same result. PATCH is not always idempotent. It depends on what the change says.

## Q2 · We have five million orders, and clients want to read them all in a list. How does your paging work?

seconds: 120

### Points

- Never returns everything, always sets a maximum page size
- Page number with offset gets slow on far pages
- Rows can be missed or repeated when data changes
- Uses a cursor: continue after the last row seen
- Sorts by a unique, fixed order, such as date and id
- Offers an export or changes feed for complete copies

### Good answer

First, there is always a limit. If the client doesn't give a page size, I choose one, and there is a maximum. The simple way is page number and offset. It is fine for a small admin screen. But for page one hundred thousand, the database must walk over all the rows before it, so it gets slower and slower. Also, if a new order arrives during reading, rows move, and the client can see one row twice or miss one. So for this list I use a cursor. The answer contains a "next" value, and it means "continue after this row". In the database, I sort by created date and id, and I ask for the rows after the last one. With a good index, page one thousand is as fast as page one. The id is important, because two orders can have the same date. If a partner really wants all five million, I offer an export file, and later only the changes.

### Many people say
"With page number and page size, and an index on the date." For the first pages this is fine, and the index helps with sorting. But the database must still walk past all the rows it skips, also with an index. A test with page one doesn't show the problem.

### Follow-up

The product manager wants to show "page 7 of 2,340". What do you tell them?

### Follow-up answer

I explain that an exact total means counting many rows on every call, and that users rarely open page two thousand. I offer "next" and "previous", good filters, and an approximate total. If they still need numbers, I can support page numbers for the first pages only, with a limit.

## Q3 · What is the job of an API gateway, and what is the job of a backend for frontend? Do we need both?

seconds: 120

### Points

- The gateway does common work for all APIs at the edge
- Gives examples: sign-in check, limits, routing, certificates
- A BFF prepares data for one type of client
- The frontend team usually owns its BFF
- No business rules in the gateway or BFF
- Starts small, and adds a BFF when clients differ

### Good answer

The gateway is one front door for all our APIs. It does the work that is the same for everybody. It checks the token, limits the number of calls, routes to the right service, and ends the TLS connection. A backend for frontend, or BFF, is different. It serves one type of client. The mobile home page needs a small answer from four services. The mobile BFF calls these four, takes only the needed fields, and returns one answer. The frontend team usually owns it, so they can change a screen without waiting for others. Do we need both? Not always. With one web client and three services, a gateway is enough. When mobile and web pull the API in different directions, I add a BFF behind the gateway. In both, I refuse business rules. If the discount is calculated in the gateway, then a partner or a batch job that uses another way gets a different price.

### Many people say
"The gateway is for security, the BFF is for the frontend, and it's best practice to have both." The first part is roughly right. But every step on the way must be deployed, watched and repaired. With only one web client, a BFF often just passes the calls on and changes nothing.

### Follow-up

Services behind the gateway: can they trust every call, because the gateway checked the token?

### Follow-up answer

No. The gateway check is the first check, not the only one. Someone inside the network could call the service directly, or the gateway can have a wrong setting. Each service checks the token again, and it also checks if this user may see this exact order. Only the service knows that.

## Q4 · Last night we renamed one field in the API. This morning the mobile app shows empty prices for many users. What do you do now, and what do you change for the future?

seconds: 150

### Points

- Brings the old field back immediately, before anything else
- Old mobile apps stay on phones, we can't update all
- Returns both fields, old and new, for some time
- Adding is safe, renaming or removing breaks clients
- Tests the contract automatically before each release
- Measures who uses the old field, then removes it

### Good answer

Now, I bring the old field back. Users see empty prices, so the discussion comes later. I roll back the release, or I return both names, the old and the new. I can't ask people to update the app, because many keep an old version for months. Then I look at how it could happen. For the future, we agree on a simple rule. Adding an optional field is fine. Renaming, removing or changing the meaning of a field is a breaking change. For a rename, we add the new field, keep the old one, tell the clients, and measure who still uses the old one. When the use is close to zero, we remove it on an announced date. If the change is really big, we make version two and run it next to version one. I also add a check in the pipeline. It compares the new OpenAPI file with the last one and stops the release when something is removed.

### Many people say
"The app team must use the new name and release a new version today." They will do it, but it helps only the people who install the update. The app stores usually check a new version first, too. And nobody has asked yet who else reads the old field, for example a partner.

### Follow-up

Where do you put the version: in the address or in a header?

### Follow-up answer

For partners I prefer the address, like "v2" in the path. Everybody can see it, test it in a browser and find it in the logs. A header keeps the address clean, but people forget it. The place is less important than the rule: few versions, clear end dates, and no surprise.

## Q5 · A team returns status 200 for everything, with "success: false" inside the body. They say it is easier for clients. What do you say?

seconds: 120

### Points

- Tools read the status code, not our body
- Monitoring shows all green while users see errors
- Clients, retries and caches can take the wrong action
- 400 means the client must change it, 500 is ours
- Uses one error format, like Problem Details
- Never shows internal details, but gives a trace id

### Good answer

I understand the wish. But the status code is not only for the client developer. The gateway, the monitoring, the caches and the retry libraries all read it. If everything is 200, the dashboard is green while customers can't pay. A cache could even store an error as a good answer. And a retry library doesn't know that it should try again. So I use the codes with their normal meaning. Codes in the 400 group say "the request has a problem, change it". Codes in the 500 group say "we have a problem, maybe try later". And 429 says "too many calls, wait". The team's wish for one simple form is still good. So all errors use one format. There is a standard for it, called Problem Details. It has a type, a title and a status, and we add an error code that never changes, and a trace id. The support team can search with this id. The stack trace never goes out.

### Many people say
"It's wrong, because REST says that you must use the status codes." The result is right, but a rule doesn't convince this team. They had a real wish: errors that are easy to handle. Show them what hurts. Most HTTP libraries will treat their failed payment as a success, so their code for errors never runs.

### Follow-up

A client sends one hundred orders in one call, and three are wrong. Which status do you return?

### Follow-up answer

I decide first if it is all or nothing. If yes, I return a 400 type code and list the three problems. If the good ones can continue, I return a success code with a result for each order, and I document this clearly. Then the client must read the results, not only the status.

## Tips

- Speak from the side of the person who uses the API, not from the database side.
- For each change, say what happens to a client that doesn't update.
- Know a few status codes really well: 201, 202, 400, 401, 403, 404, 409 and 429.

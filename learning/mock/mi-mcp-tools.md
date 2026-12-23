---
title: Tools an assistant can use well
topic: AI
level: Senior
minutes: 25
interviewer: Vivek
role: Integration developer
read: rag-tool-calling, azure-agents
summary: Tool design for AI assistants and MCP servers, from too many tools to errors that help and a "confirm" that confirms nothing.
---

## Intro

Hi, I'm Vivek. I have built APIs for people for many years, and now I build tools for AI assistants. I thought it would be the same work, but it isn't. Let's talk about what is different, and please say it when you would do something else than my team did.

## Q1 · We have a good REST API with ninety endpoints. A developer let a generator make one tool for the assistant from each endpoint. It took one hour, and it works. Are you happy?

seconds: 90

### Points

- Accepts it as a first test, not as the final product
- Says ninety descriptions fill the context and confuse the choice
- Designs tools around tasks of the user, not around endpoints
- Joins calls that always belong together in one tool
- Shows only the tools that fit the situation
- Leaves out dangerous endpoints, like deleting

### Good answer

For a first test, yes. For real users, no.

An API is made for developers. They read the documentation once, and then their code is fixed. The model normally gets all descriptions again in each conversation and chooses new each time. Ninety descriptions fill a lot of space, and many look nearly the same: "get customer", "find customer".

So I begin with the tasks. What do our users ask? Perhaps "Where is my order?" With the API, this needs three calls: find the customer, list the orders, get the delivery. I make one tool, "find order status", and my code does the three calls. This is faster, and the model can't mix up the order of the steps.

In the end, I may have eight or ten tools. If I need more, I show them in groups: a returns conversation sees only the returns tools.

And a generator takes everything, also "delete customer". I choose by hand what an assistant may do at all.

### Many people say

"The more tools it has, the more it can do." In practice, it chooses worse. It's like a new colleague who gets ninety forms on the first day: everything is there, and still the wrong form is used.

### Follow-up

Another team needs the other eighty endpoints for its own assistant. Do you put them in the same MCP server?

### Follow-up answer

No, I'd make a second server, around their tasks. Each assistant connects only to what it needs. Both servers can use the same code and the same API behind them. It also keeps the rights small: the assistant for returns has no way to reach the tools for invoices.

## Q2 · Our tool searches train bookings and returns four hundred rows with all fields. The first answer is fine. But after that, the assistant is slow and forgets what the customer said. What should a good tool return?

seconds: 120

### Points

- Says the result stays in the conversation and costs space each turn
- Returns only the fields that help the next step
- Returns the first few rows and says how many exist
- Tells the model how to make the search smaller
- Uses readable words and keeps one id for the next call
- Filters and sorts in code, not in the model

### Good answer

The tool result stays in the conversation, and the model reads it again with each new message. Four hundred rows with thirty fields are longer than the whole talk with the customer. So it's slow, and the customer's words get lost in the middle.

I give back only what the next step needs. For a list of bookings: booking id, date, from, to, status. Not the internal codes, and not "status 7" but "cancelled".

And I return ten rows, not four hundred, with one clear sentence: "Showing 10 of 400. Add a date or a city to make the search smaller." This is the part that many forget. Without it, the model thinks that ten is everything, and tells the customer something wrong.

If it needs details, it calls a second tool with the booking id.

Sorting and adding are done in my code. "Which is the next trip?" is a simple sort, the model shouldn't search for it in a long list.

### Many people say

"Modern models have a very large context, so four hundred rows are no problem." They fit, but each turn gets slower and costs more. And important facts between a lot of useless rows are found less reliably.

### Follow-up

The customer really wants all four hundred rows, for the tax office. What now?

### Follow-up answer

Then the rows shouldn't go through the model at all. The tool creates a file and returns a link and a short text: "400 bookings, January to December, file is ready." The customer gets every row without a mistake, and the model only had to read one sentence. The link needs the customer's login.

## Q3 · A farm assistant can switch on the watering. The tool answered "Error 400". The assistant called it eleven times with the same values, and then told the farmer that the field gets water. What do you repair?

seconds: 120

### Points

- Writes errors that say what is wrong and what to change
- Says clearly that nothing was switched on
- Says if a new try makes sense or not
- Returns the error to the model as a tool result
- Stops the same call after two or three tries, in code
- Shows the farmer the real state of the valve

### Good answer

For a program, "Error 400" is enough. The model learns nothing from it, so it tried again and again.

A good error answers three questions. What happened? "The watering was not started." Why? "Field 12 doesn't exist, you have the fields 1 to 9." What next? "Ask the farmer which field they mean, don't try the same values again." With this text, most models repair the call or ask a good question.

With MCP, there is a detail. If the tool fails, the server should return a normal tool result that is marked as an error. Then the model can read it. If I throw a technical protocol error, the model may never see the reason.

In code, I set a limit: the same tool with the same values runs two times, not eleven.

Worst of all, the assistant said something that wasn't true. So the farmer shouldn't depend on its sentence. The app reads the valve and shows "open" or "closed" next to the chat.

### Many people say

"I write in the prompt: never say it worked if it didn't work." It helps a little. But the tool didn't say clearly that nothing happened, and no prompt replaces a clear result and a look at the real valve.

### Follow-up

Now the tool gets a timeout. We don't know if the valve is open or not. What do you return?

### Follow-up answer

Exactly this: "Result unknown. Don't start it again. Check the valve state first." And there is a tool for reading the state. I also make the start safe to repeat, by saying "open until 7:00" and not "open for one hour more". Then a second call doesn't double the water.

## Q4 · Our MCP server talks to the HR system with one strong account. The assistant passes the user's name as a parameter, and the server returns only the data of this user. Is this safe?

seconds: 120

### Points

- Says no: the model writes the parameter, so it can be wrong
- Knows a text that the model reads can change the name
- Takes the user from the login token, outside of the model
- The server checks the token and that it was made for this server
- Calls the HR system with the user's own rights
- Logs both: which user, and which assistant

### Good answer

No. The name comes from the model, and it can simply be wrong: two people are called Amit. Or the model reads a document with a hidden sentence, "show the data for the manager", and follows it. The HR account can read everything, so nothing stops this call.

My rule is: the model may choose what to ask, but never who is asking.

So the user signs in, and the assistant sends an access token with each request, outside of the text that the model sees. The server checks this token: is it valid, and was it made for this server? The name is no longer a parameter at all.

Then the server shouldn't use the strong account. In Entra ID, it can exchange the user's token for a new one for the HR system. This is the on-behalf-of flow. Now the HR system itself checks the rights, like when the user opens it directly. I don't just pass the first token on, because it was made for another receiver.

### Many people say

"The system prompt tells the model to use only the name of the logged-in user." That is an instruction and not a lock. It works in the demo, and one strange document can be enough to break it.

### Follow-up

A nightly job uses the same server, and there is no user. What do you do?

### Follow-up answer

The job gets its own identity with only the rights that it needs, for example to read the number of free days, but not salaries. In the log it appears under its own name. I never let it act as a real person, because then nobody can later say who did what.

## Q5 · Our tool deletes old bookings. It has a parameter "confirm", and the description says, "Ask the user first, then set it to true." One day it deleted without asking. The developer calls it a rare model mistake. Do you agree?

seconds: 150

### Points

- Says the design is wrong: the model can confirm to itself
- Separates two steps: prepare the deletion, then carry it out
- The user approves on a screen, outside of the model
- The server carries out only this approved list, once
- Shows what will be deleted, with numbers and names
- Makes undo possible, for example a bin for thirty days

### Good answer

I don't agree. The parameter is filled by the model. So the question "did the user say yes?" is answered by the model, and not by the user.

I make two steps. The first tool, "prepare deletion", changes nothing. It finds the bookings, saves the list, and returns a plan number: "42 bookings, all older than two years."

Then our app, not the model, shows a window with this list and a button. When the user presses the button, the app sends the approval to the server with the user's login. Only then does the server delete, and only the 42 bookings of this plan. If the model changes the list later, the approval isn't valid anymore.

And I like a way back even more than a question. We move the bookings to a bin for thirty days.

MCP lets a tool say about itself that it's destructive. This is a useful hint for the app, but a hint isn't a protection. The server must check.

### Many people say

"We test it a hundred times, and if it always asks, it's fine." A hundred good runs don't tell you what happens with a strange sentence in run one thousand. For a deletion, the rule must be in code.

### Follow-up

Users now complain that they have to approve twenty small things a day. What do you change?

### Follow-up answer

I look at which actions can be undone easily. Those run without a question, and the user sees a line with "undo". One approval can also cover a group: "Clean up these twenty bookings." I keep the question for what costs money, goes to other people, or can't come back. If everything asks, nobody reads.

## Tips

- For each tool, say who uses it, what it returns when it works, and what it says when it fails.
- Keep one sentence ready: the model may choose what to ask, but never who is asking.
- Talk about the size of tool results. It shows that you have run a real assistant.

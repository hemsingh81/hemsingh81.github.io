---
title: An assistant for five thousand phone calls
topic: AI
level: Architect
minutes: 25
interviewer: Kavita
role: Architect
read: arch-ai-integration, azure-production, rag-story
summary: Design an AI assistant for support people, with a customer waiting on the phone, live data and a provider that can fail.
---

## Intro

Hi, I'm Kavita, an architect. Today you design one system with me, an assistant for the support people of a phone company. You don't need to draw, only talk. I care less about product names and more about the order of your decisions.

## Q1 · We have five thousand support people on the phone. The director says, "Give them an AI assistant." Before you design anything: how do you choose the first task for it?

seconds: 120

### Points

- Listens to real calls and sees where the time goes
- Compares tasks by time saved and by harm of a mistake
- Chooses one small task, not everything at once
- Names a number that must get better, and measures it today
- Starts with one team, and compares it with another team
- Says what the assistant will not do in the first step

### Good answer

I sit next to support people for two days and listen. "AI assistant" isn't a task yet, so I want to see where the minutes go.

Let's say a call takes eight minutes. Two minutes go into searching the handbook, and two more into writing the note after the call.

Now I compare the two tasks. If a summary is a bit wrong, the support person sees it at once, because they were in the call. If a rule from the handbook is wrong, the customer hears it. So I begin with the note after the call. It saves time in every call, and a mistake does little harm. The search in the handbook comes second.

Before we build, I measure today's time for the note. Then one team of a hundred people uses the assistant for four weeks, and a similar team doesn't.

I also say aloud what isn't included: it doesn't talk to customers, and it changes no contract.

### Many people say

"We build a chatbot that knows everything about the company." Then nobody can say if it's good, and support people must think of a question while the customer is talking. One task inside their normal screen helps more.

### Follow-up

The director is disappointed. "Only notes? I promised the board something bigger." What do you say?

### Follow-up answer

I show the size of the small thing. One minute saved in a hundred and twenty thousand calls a day is two thousand hours. And the notes help the next step, because we learn what customers really ask. I offer a plan with three steps and a number for each. The director can show this to the board.

## Q2 · Now the second task, finding the right answer during the call. The customer is waiting on the line. Search, sorting and the model together need nine seconds. The support person can wait three. What do you design?

seconds: 150

### Points

- Asks what the person needs first: the right page or a full text
- Loads customer data when the call begins, not at the question
- Shows the found pages after about one second
- Then lets the short answer appear word by word
- Uses a small, fast model and fewer texts, and tests the quality
- Prepares the most common questions before

### Good answer

I ask what must be on the screen after three seconds.

The customer calls, and we know the number. In this moment, we load the contract, the last calls and open faults. That's before the first question, so nobody waits for it.

When the question comes, the search needs perhaps half a second. I show the two best pages at once, with the important line marked. An experienced person often needs only this. Below it, the written answer begins to appear, word by word. So the person reads after one second and has the full text after four or five.

Then I look at the big parts. Does the sorting step really improve the result? Can a small model write three good sentences from only two pages? I test it with real questions, because a fast wrong answer is worse.

And the most common hundred questions get a prepared answer that a person has checked. They come without any model.

So I measure the time until the first useful line.

### Many people say

"We take a faster model, and we show a nice waiting animation." A faster model helps with one part of the nine seconds. And an animation doesn't help a person who has a customer on the line and must say something now.

### Follow-up

Someone proposes: we listen to the call and show answers before the support person asks. Good idea?

### Follow-up answer

It removes the waiting completely, so I like it as a later step. But the screen would change all the time, and that disturbs people. I'd show only one quiet hint, and only when the system is quite sure. Before that, we must ask our privacy colleagues if calls may be processed like this, and tell the customers.

## Q3 · For good answers, we need the handbook, the customer's contract and the list of network faults right now. A developer wants to put all three into the vector index. "One search for everything." What do you think?

seconds: 120

### Points

- Handbook: yes, because it's text and changes slowly
- Contract: from the contract system, for this customer only
- Faults: live from the fault system, never an old copy
- Says a similarity search could bring a stranger's contract
- Loads the contract by customer number, in code
- Asks for each source how old it may be

### Good answer

I'd put only the handbook there. For each source I ask: how old may it be, and who may see it?

The handbook changes a few times a week and is the same for everybody. People ask it in many different words, so vector search is good for it.

The contract is different. I know the customer number, so I don't need a search for something similar. I need this one contract, and my code reads it from the contract system. In a vector index, contracts look nearly the same. If one filter is missing, the support person sees the contract of a stranger.

The network faults change every minute. An index that is ten minutes old says "no fault in Jaipur" while half the city calls us. So we ask the fault system live, by the customer's area.

Then my code puts the three parts together, each with a title and a time: "Faults, as of 10:42". It's a bit more work, but each fact comes from the place where it's true.

### Many people say

"One index is simpler to build and to search." It's simpler on the first day. After that, you copy live data around the clock, and you must protect every customer's contract a second time, in a new place.

### Follow-up

The contract system is slow and sometimes needs six seconds. What do you do?

### Follow-up answer

We load it when the call begins, so it's normally ready before the question. If it isn't there, the assistant answers with the general rule and says clearly, "Contract not loaded yet." It must not guess the customer's plan. And I never save the contract longer than the call, unless the owners of the data agree.

## Q4 · Monday at ten, our busiest hour. The model provider returns only errors, for forty minutes. Five thousand people have a customer on the phone. What do they see on the screen, and what did you prepare?

seconds: 150

### Points

- The search for pages still works, because it needs no text model
- A clear line says that written answers are off for now
- Stops calling the broken service after some failures
- Has a second model or region, tested with our own questions
- Checks before that the second one can carry the full load
- Practises the case, so people can work without the assistant

### Good answer

The written answer is gone, but the pages of the handbook are still found and shown. For this I need the search to be independent. If the question must be turned into a vector by the same provider, it fails too. So a normal keyword search stands ready.

A line on the screen says, "No written answers at the moment, please use the pages." Our system stops calling the provider after some failures. Otherwise all screens wait each time.

Then the second way. We have another model prepared, maybe in another region or from another provider. Two things are often forgotten here. The prompt was written for the first model, so we test the second one every month with the same questions. And its limits must fit five thousand people. If it can carry only a third, I give it to new colleagues first, they need it most.

Last, the human part. Once in a few months, each team works one hour without the assistant.

### Many people say

"We have a second provider, so we switch over." Many teams discover on that day that the second model answers in another format, or allows only a small part of the traffic. A fallback that nobody has tried is only a hope.

### Follow-up

The provider is back after forty minutes. Do you switch all five thousand people back at once?

### Follow-up answer

No, step by step: one team, then a quarter, then all, with some minutes between. Everybody who was hurt by the same fault comes back in this moment, so the provider can fall again. If the second model works well, there's no hurry. I'd even wait until the busy hour is over.

## Q5 · After three months, support people accept ninety percent of the suggested answers without a change. The director says, "Then let it talk to the customers directly." What do you tell them?

seconds: 120

### Points

- Says "accepted" does not mean "correct"
- People under time pressure press accept quickly
- The person also decides when to ask and what to say
- Checks a sample of accepted answers with experts
- Looks at what happened in the other ten percent
- Offers a small start with simple, harmless topics

### Good answer

I tell the director that the ninety percent is a nice number about our people, and not yet about the answers.

First, somebody with the next caller waiting presses "accept" fast. So experts read three hundred accepted answers, and they don't see that these were accepted. Maybe they find that eighty-two of a hundred are really correct.

Second, the person does invisible work. They listen to a confused customer and find the clear question. They leave out an answer that would make an angry customer angrier.

Third, what about the other ten percent? If one of them would have closed the wrong contract, this person was our protection.

But I don't say never. I offer a start with topics where a mistake does little harm, such as "How do I restart my router?" The customer can reach a person at any time. We compare: is the problem solved, and does the customer call again within three days? Cancelling a contract and talking about money stay with people for now.

### Many people say

"Ninety percent is not enough, we need ninety-nine." It sounds careful, but it accepts the wrong measure. Also ninety-nine percent accepted says little if nobody has checked whether the accepted answers were right.

### Follow-up

The simple topics go well. Which topic comes next, and who decides?

### Follow-up answer

I make a small table with two questions: what does a mistake cost, and can we undo it? The next topic is the one with many calls and small harm, such as changing the date of a technician's visit. The head of support decides, not the technical team, because support must answer when a customer complains.

## Tips

- Say first which task you choose and which you leave out. The design follows from it.
- Ask of each data source: how old may it be, and who may see it?
- Describe what the user sees when a part fails. Many designs end before this point.

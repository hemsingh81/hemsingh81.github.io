---
title: Numbers without a calculator
topic: System design
level: Junior
minutes: 25
interviewer: Ritu
role: Cloud engineer
read: sd-numbers, sd-interview-framework
summary: Turn users into requests, bytes into years, and see quickly when a number can't be right.
---

## Intro

Hi, I am Ritu, a cloud engineer. We will calculate a little today, but don't worry, nobody needs exact results. I want to hear how you round, what you assume, and what you do with the result. Take a sheet of paper, and please think aloud.

## Q1 · A city has a bus app with two million daily users. Each one looks at it five times a day. How many requests per second must the system be able to answer?

seconds: 120

### Points

- Two million times five is ten million looks a day
- Rounds a day to one hundred thousand seconds
- About one hundred looks per second on average
- One look can be several requests
- People travel at the same hours, so the peak is much higher
- Says each assumption aloud

### Good answer

Two million users times five is ten million looks a day. A day has 86,400 seconds. I round it to one hundred thousand, because then I can do it in my head. So ten million divided by one hundred thousand is one hundred looks per second.

But I am not finished, because two things are missing.

First, one look is not one request. When I open the app, it may load the stops near me, the next buses, the messages and the map. I assume four requests. So we have four hundred per second.

Second, that is an average over day and night. People go to work between seven and nine. I assume that the peak is five times the average. So I plan for about two thousand requests per second.

The result is twenty times higher than my first number. That is why I say my two assumptions aloud: four requests per look, five times at the peak. If you know better numbers, we change them.

### Many people say

"Ten million divided by 86,400 is 115.7 requests per second." The calculation is right, and very exact. But the system would fall over at eight in the morning. The digits after the point look careful, while the two big factors, requests per look and the peak, are missing.

### Follow-up

You guessed "five times" for the peak. Now I tell you: half of all looks happen between seven and nine in the morning. Was your guess good?

### Follow-up answer

Half is five million looks in two hours, about seven thousand seconds. That is about seven hundred looks per second, and with four requests each, nearly three thousand. My two thousand was too low. Half of the traffic in one twelfth of the day is a factor of six, not five. I would plan for three thousand and add some reserve.

## Q2 · A factory has three thousand machines. Each sends a message of two hundred bytes every second. A colleague says: "Two hundred bytes is nothing. We keep everything for ever." What do you calculate for them?

seconds: 120

### Points

- Three thousand times two hundred bytes is 600 kilobytes per second
- That is about fifty gigabytes a day
- Nearly twenty terabytes a year
- Copies and indexes make it several times more
- Asks who needs each second after a month
- Keeps old data as averages per minute

### Good answer

One message is nothing, that is true. But three thousand messages of two hundred bytes are six hundred kilobytes, every second.

A day has nearly one hundred thousand seconds. So it is less than sixty gigabytes a day. The exact number is about fifty-two. Times 365 is about nineteen terabytes a year. Databases often keep three copies, and an index needs space too. So I would say sixty terabytes in the first year, and it grows each year.

It is possible, but do we want it? I ask: who looks at a single second from last March? If a machine breaks, the engineers perhaps want the last thirty days in detail. After that, an average, a lowest and a highest value per minute is enough. Then we keep one entry for each minute and not sixty. So the old data becomes many times smaller.

My proposal: thirty days complete, two years per minute, and the raw data of a broken machine is saved separately. "For ever" is a decision with a bill, and somebody should make it knowingly.

### Many people say

"Storage is cheap, so it doesn't matter." The storage may be cheap, but somebody must also search in it, back it up and restore it. A restore of sixty terabytes takes long. Small things that come every second are the ones that grow without being noticed.

### Follow-up

We look at the real messages. The values need two hundred bytes, but the message has one thousand, because it is JSON with long field names. What changes?

### Follow-up answer

Everything times five: about 260 gigabytes a day and ninety-five terabytes a year, before copies. And most of it is the same words again and again. Compression helps a lot here, because equal words compress well. So I would store the data in a compact format with columns, and keep JSON only for the way from the machine to us.

## Q3 · At nine o'clock, six hundred pupils each download a homework video of one hundred megabytes. A colleague says: "The school server has a one gigabit line, so it is done in one minute." Is that right?

seconds: 120

### Points

- Together it is sixty gigabytes
- A line is measured in bits, a file in bytes
- One gigabit per second is about 125 megabytes per second
- So at least eight minutes, not one
- In real life less than the full line is usable
- Playing while loading needs much less at once

### Good answer

No. My colleague mixed bits and bytes, and that happens to many people.

Six hundred times one hundred megabytes is sixty gigabytes. They divided this by one gigabyte per second and got sixty seconds. But a one gigabit line carries one gigabit, and a byte has eight bits. So it is about 125 megabytes per second. Sixty gigabytes divided by that is 480 seconds, so eight minutes. In real life perhaps ten or more, because we never get the full line.

But I would ask another question. Must they have the full file before they start? If the video runs ten minutes, one hundred megabytes in six hundred seconds is about 170 kilobytes per second for each pupil. For all together it is one hundred megabytes per second. That fits just below the 125. So if they watch while it loads, it works, but there is almost no reserve.

I would put the video on a CDN, or let the app load it the evening before.

### Many people say

"One minute sounds right, a gigabit is fast." It sounds right because both words begin with "giga". A small habit helps: write "bit" or "byte" next to each number. The mistake is a factor of eight, enough to destroy the first lesson.

### Follow-up

All six hundred pupils sit in the same building. Does the CDN solve it?

### Follow-up answer

Not alone. The CDN frees the line of the server, but all videos still come through the internet line of the school. If this line also has one gigabit, we have the same eight minutes in another place. Then a copy inside the building helps, or the pupils load it at home.

## Q4 · You estimate a small parking app with one hundred thousand drivers a day, and your result is: we need four hundred servers. What do you do before you say this number aloud?

seconds: 90

### Points

- Feels that the result can't be right for a small app
- Compares it with something that is already known
- Checks units: per day or per second, bits or bytes, thousand or million
- Calculates a second time in another way
- Tells the interviewer openly about the check

### Good answer

I stop, because this can't be right. One hundred thousand drivers with four hundred servers would be 250 drivers for each server in a whole day. A laptop could do more.

So I calculate again from the other side. If each driver makes ten requests, that is one million a day. Divided by one hundred thousand seconds, it is ten per second. At the peak perhaps one hundred. A normal server can answer at least some hundred simple requests per second. So one server is enough, and I take two, in case one fails.

Now I look for the mistake in the first way. Typical ones are a day taken as a second, a million in place of a thousand, or bits and bytes. Here I probably took all drivers of the day as if they were in the app at the same second.

I would say all of this aloud: "My result looks strange, let me check." At work it is the same. Everybody makes mistakes. Good people notice.

### Many people say

"Four hundred servers, because this is what the formula says." The formula is only as good as the numbers that go in. Somebody who doesn't stop here would also not stop when a bill or a report shows something impossible. The check is more important than the result.

### Follow-up

You found it: you counted all drivers at once. Each one uses the app for about two minutes. How many are really there at the same time?

### Follow-up answer

One hundred thousand drivers times two minutes is two hundred thousand minutes of use. A day has 1,440 minutes. So about 140 people are in the app at the same moment, on average. At the peak, maybe seven hundred. I need this step whenever I hear "users per day".

## Q5 · For the booking system of all clinics in a big city, you estimate forty requests per second. The candidate before you said sixty. Whose answer is better?

seconds: 120

### Points

- Both numbers lead to the same design
- An estimate should show the size, not the exact value
- It matters when it crosses a border that changes the design
- Names such a border, like one database or many
- The assumptions are more important than the result

### Good answer

For me, both are equally good, because we would build the same system. With forty or sixty requests per second, two web servers and one normal database are enough. The second server is there for a failure, not for the load.

An estimate has one job: it tells me in which size of world I am. Tens, thousands, or millions? Inside one size, the design stays the same. It changes only at certain borders. Does the data still fit into the memory of one machine? Can one database still take all the writes?

So I compare my number with the nearest border. As a rule of thumb, one good database can handle some thousand simple requests per second. I am at forty. Even if I am wrong by ten times, I am at four hundred, and nothing changes. So I stop calculating and use the time for real questions, like who may see the data of a patient.

If my number were near a border, then I would be more careful, and I would measure and not guess.

### Many people say

"I must know who calculated more exactly." In school, the exact result wins. Here, both used guesses, so nobody can be exact. Ten more minutes on "forty or sixty" bring no better system. The candidate should ask what we would do differently with the other number.

### Follow-up

And if you say four hundred, and the other one says forty thousand?

### Follow-up answer

Then one of us builds the wrong system, and we must talk. There is a border between these numbers: a cache, many servers, perhaps divided data. I would put our assumptions next to each other: users, looks per day, requests per look, peak. Mostly, only one line is very different, and this is the one to check.

## Tips

- Round early: a day is one hundred thousand seconds, a year is thirty million.
- Say the unit with every number. Most mistakes hide between bits and bytes, or day and second.
- End each estimate with a decision: "so one database is enough" or "so we need a CDN".

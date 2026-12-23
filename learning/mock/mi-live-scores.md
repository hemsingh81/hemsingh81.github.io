---
title: Ten million people wait for the last ball
topic: System design
level: Senior
minutes: 25
interviewer: Karan
role: Frontend and mobile developer
read: sd-networking, sd-scaling, sd-case-chat
summary: One small score, a huge crowd. When simple files beat open connections, and where the seconds are really lost.
---

## Intro

Hi, I am Karan, I build web and mobile apps. Today we show live cricket scores. The data is tiny, a few numbers, but the crowd is very large and everybody looks at the same moment. I like it when you use small numbers from your head, so please calculate aloud.

## Q1 · Ten million people follow a match in our app. The score changes about every forty seconds. A developer wants to open a WebSocket for every phone, "because it is live". Would you do it?

seconds: 120

### Points

- Everybody needs the same small data, in one direction only
- A small file that phones ask for every few seconds
- A CDN can answer nearly all these requests
- Ten million open connections need many servers and much care
- A few seconds of delay is fine for a normal fan
- Says when a connection is the better choice

### Good answer

For the normal fan, no. I would use the most boring thing that works: a small file with the score. Each phone asks for it every five seconds.

That sounds like a lot: ten million phones, every five seconds, is two million requests per second. But all of them want the same file, and nobody has private data in it. So a CDN answers them near the user. Our own servers only write a new file after each ball.

With WebSocket, we would hold ten million open connections. Each needs memory, each must be moved when we release a new version, and each comes back when a server dies. We take this work when messages are different for each person or go in both directions, like in a chat. Here, neither is true.

The price of my way is delay: up to five seconds, plus the cache time. For a fan on the bus, that is fine.

If we add a game where one second matters, I decide again. Then a connection makes sense.

### Many people say

"Polling is old, real time means WebSocket." The user can't see the technology. They see a score that is three seconds old in both cases. This answer chooses the tool by its name, and forgets to compare the need with ten million open connections.

### Follow-up

Now the guessing game comes, for two hundred thousand paying users. They need each ball in less than one second. What do you build?

### Follow-up answer

For them I open connections, and for the others nothing changes. Two hundred thousand is a size that some servers can carry. The data only goes from us to the phone, so server-sent events can be enough. Their guesses come as normal requests. If this part fails, the app falls back to the file, and the game pauses.

## Q2 · Our score file lives in the CDN with a cache time of two seconds. So our own server should be nearly idle. But we see twenty thousand requests per second on it. What would you check?

seconds: 120

### Points

- Something makes each request look like a different file
- For example a time stamp that the app adds to the address
- Or cookies and login headers that stop the caching
- When the file gets old, many requests can pass at once
- One request refreshes, the others wait or get the old file
- A middle cache between the many CDN places and our server

### Good answer

With a two-second cache, each CDN location should ask us about once in two seconds. That is perhaps some hundred requests per second for all of them. Twenty thousand means that the cache doesn't work for many requests.

My first suspect is the address. Developers often add a random number or the current time to it, because they once wanted to avoid an old answer. For the CDN, each of these addresses is a new file. I look at ten real addresses.

The second suspect is headers. With a cookie, or the word "private", the CDN often doesn't store the answer.

If both are clean, I look at the moment when the file gets old. A thousand people ask in the same location before the new file is there. The CDN should send only one request to us and let the others wait, or give them the old score for one more second. Most CDNs can do this, but I check the setting.

And with many locations, a middle cache helps, so they don't all come to us.

### Many people say

"Make the cache time longer, ten seconds." If each request has its own address, a longer time changes nothing, because no address is ever asked twice. We would only get older scores for the few that work. First find out why they miss.

### Follow-up

The old balls of the match never change. Can we cache them better than the score?

### Follow-up answer

Yes, for a very long time. Each finished over gets its own file with its number in the name. Phones and CDN can keep it for days. Only one tiny file changes: the current score and the number of the newest over. If the umpire corrects an old ball, we publish a new file with a new version number and point to that.

## Q3 · Fans send us screenshots. The score shows 131, then 124, then 131 again. Our database is correct the whole time. How can a score go backwards, and what do you change?

seconds: 150

### Points

- Two requests can reach two CDN places with files of different age
- An older answer can arrive after a newer one
- Each version of the score gets a rising version number
- The app ignores a version that is older than the one it shows
- Doesn't compare the runs, because a correction can lower the score
- Sends the full score each time, not "plus four"

### Good answer

The database has one truth, but there are many copies on the way. The phone asks a CDN machine that already has 131. Five seconds later, its request goes to another machine, which still has the older file with 124. Or two answers cross on a bad network, and the older one arrives last.

So each score that we publish gets a version number, and the number only goes up. The app remembers the highest one that it has shown. If an answer has a lower version, it is ignored.

Many people have a quicker idea: "Never show a smaller score." Sometimes the umpire takes four runs back, and then the smaller score is the right one. So we compare the version, never the runs.

And each answer carries the full score. If we send only "plus four", one lost or doubled message makes the phone wrong until the end of the match. With the full score, the next good answer repairs everything.

### Many people say

"The CDN is broken, we should switch the cache off." The cache does what we asked: each place may be two seconds old. Without it, ten million phones come to our servers. And answers can still overtake each other on the network, so the jump would not even be gone.

### Follow-up

The score is safe now. But Shyam had no network for three overs, and eighteen balls of the text commentary are missing. Why does your rule not help here?

### Follow-up answer

Because the commentary is a list and not a state. For the score, the newest version is enough. In a list, each entry counts. So each over is a small file, and the app compares which overs it has with the number of the current over. It loads the missing three.

## Q4 · The score worked well for three hours. Before the last over, we send a push message: "Don't miss the final!" One minute later login and payment fail, though the score is still fine. What happened?

seconds: 150

### Points

- The push message brought millions of people at the same minute
- Opening the app calls many services, not only the score
- Those services are not cached like the score
- Now: switches off what is not needed for the match
- Later: the score screen works without login or profile
- Later: sends the push message in groups, and tests app starts

### Good answer

We called the crowd ourselves. The score was ready for ten million people, because it sits in the CDN. But a person who opens the app doesn't only load the score. The app renews the login, loads the profile, the subscription, the advertisements, the settings. Maybe eight calls, and none of them comes from the CDN. Payment needs the login too, so it fails with it.

So five million app starts in a minute are forty million calls. The score was strong, and everything around it was small.

Now, during the last over, I switch things off: no profile picture, no recommendations, and a login that is still valid now stays valid for the next hour, without a renewal.

For the next match, I change the order in the app. The score screen appears first, without login. Everything else comes later, and only if it is needed.

The push message goes out in groups over two or three minutes.

And our load test must play the right scene. We never tested millions who open the app together.

### Many people say

"The login service needs more servers." Perhaps, but for one minute per match? We would pay for a crowd that we made ourselves. The better question is why somebody needs a login to read a public score, and why all phones were called at the same second.

### Follow-up

You have a switch that turns off advertisements and recommendations. In the hot minute, nobody dares to press it. What was missing?

### Follow-up answer

A decision before the match. We write down: if app starts fail for more than two minutes, the person on duty presses switch one, without asking anybody. The advertising team agrees to it on a quiet day and knows what it costs. And we press it once in a small match, so everybody has seen that it works.

## Q5 · My boss says: "On TV the fans see the wicket four seconds before our app shows it. Make our servers faster." Our servers need thirty milliseconds. What do you tell them?

seconds: 120

### Points

- Thirty milliseconds can't explain four seconds
- Measures every step from the field to the screen
- A person types the ball in, and that takes seconds
- Asking every five seconds costs half of that on average
- Cache time adds its own part
- Improves the biggest part first, not the easiest

### Good answer

I tell my boss that we could make the servers ten times faster and no fan would feel it. Thirty milliseconds is less than one percent of the four seconds.

So I put a time stamp on each step. This is an example of how it might look. A person in the stadium sees the ball and types it in: two seconds. The data company sends it to us: half a second. Our server: almost nothing. The CDN keeps the old file for up to two seconds, so one second on average. The phone asks every five seconds, so on average it loses two and a half. That is about six seconds, and our code is the smallest part.

TV has its own delay, so four seconds of difference can fit.

Now I can choose. In the last overs, the phone could ask every two seconds, and the cache time goes to one. This saves about two seconds, and we change only two settings.

### Many people say

"We need faster servers, or a new language for the backend." It answers the boss but not the fan. Without a measurement of each step, a team can work for three months on the thirty milliseconds, and the wicket still comes four seconds late.

### Follow-up

Another fan complains about the opposite. They watch the match as a video in our app, and the score shows the wicket before they see it.

### Follow-up answer

The fan is right, for them we are too early. Internet video is often many seconds late. When somebody watches the video, the score must follow the time of the video, not the real time. So the entries carry the match time, and the player shows them at the right place.

## Tips

- Ask first if the data is the same for everybody. The answer changes the full design.
- Say what the user sees when two copies differ. A late score is fine, a jumping one is not.
- When somebody says "faster", draw all steps and put seconds next to them.

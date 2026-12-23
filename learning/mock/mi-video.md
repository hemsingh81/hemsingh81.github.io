---
title: Design video upload and streaming
topic: System design
level: Architect
minutes: 25
interviewer: Manoj
role: Cloud engineer
read: sd-case-video, sd-data-pipelines, sc-s2-c1, sc-s2-c2
summary: From a large file on a weak network to smooth playback, with a bill that finance accepts.
---

## Intro

Hello, I am Manoj, a cloud engineer. We will design a video platform: creators upload films, and viewers watch them on phones and televisions. I pay a lot of attention to cost, so please think about it in every answer.

## Q1 · A creator uploads a four gigabyte film on a weak mobile network. How do you make this work?

seconds: 120

### Points

- Cuts the file into small parts, for example eight megabytes each
- Sends only the missing parts again after a break
- The file goes directly to blob storage, not through our servers
- Our API gives a signed link with a short life
- Checks each part with a checksum and joins them at the end
- Removes parts of uploads that were never finished

### Good answer

One single upload of four gigabytes will fail on this network, and then the creator starts from zero. So the app cuts the file into parts of about eight megabytes, which makes about five hundred parts. If the network breaks after part three hundred, the app asks which parts we have and continues with the next one.

The data does not go through our web servers. The app asks our API for permission. The API checks the user and gives a signed link, which allows only this upload for a short time. Then the phone sends the parts directly to blob storage. On Azure this is a block blob with a SAS link.

Each part has a checksum, so we notice damaged data. When all parts are there, the app calls "complete". Storage joins the parts, and we start the next step.

Some creators never finish. So a clean-up rule must remove open parts after a few days, or we pay for them.

### Many people say
"I increase the upload limit and the timeout on the web server." Then the request is allowed to take an hour, but the network still breaks after ten minutes. For a file of twenty megabytes, this answer is fine. Here, the server also holds a connection for each creator during the whole upload.

### Follow-up

How do you stop somebody from uploading a huge file, or something that is not a video?

### Follow-up answer

The API checks the plan of the user and the promised size before it gives the link. After the upload I check the real size and open the file with a safe, isolated tool to see if it is really a video. The file name proves nothing. Only then does the encoding start.

## Q2 · The upload is complete. What happens until people can watch the film?

seconds: 150

### Points

- An event starts the work in the background, the creator does not wait
- Splits the film into short pieces and encodes them in parallel
- Makes several qualities, for example from 240p up to 1080p
- Writes a manifest, a small file that lists qualities and pieces
- A failed piece is done again without starting from zero
- Publishes low qualities first, and shows the status to the creator

### Good answer

The completed upload sends an event, and a workflow starts in the background. The creator sees the status "processing" and can close the app.

First, a worker checks the file and splits it into short pieces, for example a few seconds each. Then many workers encode the pieces at the same time. For each piece we make several versions: 240p for a weak phone network, up to 1080p or more for a television.

When the pieces are ready, we write a manifest. This is a small text file that tells the player which qualities exist and where the pieces are. HLS and DASH are the two common formats.

Each piece is a separate job, and doing it twice gives the same result. So if one worker dies, only that piece is done again. This also lets me use cheap spot machines, which the cloud can take away at any time.

I publish the lower qualities as soon as they are ready, and add the high ones later.

### Many people say
"A background job converts the film to MP4, and then it is online." The background job is right. But one MP4 has one quality, so a phone on a weak network must load the same data as a television. And one job for a film of two hours starts again from zero after a crash.

### Follow-up

How do you stop one creator with three hundred films from blocking all the others?

### Follow-up answer

I do not use one simple line. Each creator can have only a certain number of jobs running at the same time, for example twenty. The rest waits. I also keep a separate queue for short, urgent films. So the big customer still gets everything, just spread over the night.

## Q3 · A viewer leaves home in the middle of a film, and the phone changes from fast Wi-Fi to a weak mobile network. Why does the film not stop?

seconds: 120

### Points

- This is adaptive bitrate streaming
- The player, not the server, chooses the quality for each piece
- All qualities are cut at the same moments, so switching is clean
- The player keeps some seconds in a buffer
- Pieces are normal files, so the CDN can keep them near the viewer
- Private films need signed links or cookies

### Good answer

Because the film is not one file. It is many short pieces of a few seconds, and each piece exists in several qualities. This is called adaptive bitrate streaming.

The player reads the manifest first. Then it loads piece after piece and measures how fast they arrive. On Wi-Fi it takes 1080p. When the network gets weak, it takes the next piece in 360p. All qualities are cut at exactly the same moments, so the change is clean. The player also holds perhaps twenty or thirty seconds in a buffer, and this covers the walk out of the door.

Pieces are normal files over HTTP. A CDN can keep them near the viewer, and most requests never reach our storage.

For paid films, the links or cookies are signed and end after some time, and the content is also encrypted with DRM if the film owner asks for it. I keep the signature out of the cache key, so all viewers still share the same cached piece.

### Many people say
"The CDN is fast, and the player has a buffer." Both help, and both are part of the answer. But a buffer only covers some seconds. If the network stays weak and the film stays in 1080p, the buffer gets empty and the film stops. Something must become smaller, and that is the quality.

### Follow-up

Why not make the pieces very short, like half a second, so the player can react faster?

### Follow-up answer

Each piece must start with a full picture, which is large. So very short pieces compress badly, and they cause many more requests. For films, a few seconds is a good size. For live sport I go shorter, because there the delay matters more than the extra data.

## Q4 · Finance says the video bill doubled in three months, but people watch only twenty percent more. Where do you look?

seconds: 150

### Points

- Splits the bill into delivery, storage and encoding first
- Calculates the cost per hour watched and compares the months
- Checks if the CDN hit ratio has dropped
- Checks what changed, like a new quality or a new cache key
- Stores old, rarely watched films in fewer qualities or colder storage
- Sets an alert on cost per hour watched

### Good answer

I do not guess. I split the bill into three parts: delivery to viewers, storage, and encoding. Then I calculate the cost per hour watched for each month.

If it is delivery, I look at the CDN hit ratio. Suppose it fell from ninety-five to eighty percent. Then four times more data comes from our storage. A typical reason is a release that put a user token into the address of each piece, so every viewer has an own copy in the cache.

If it is storage, I look at old films. Most views go to a small number of new films. For an old film that nobody watches, I keep one good master in cold storage and a few common qualities.

If it is encoding, I check if we encode the same films again, or make qualities that nobody uses.

After the repair, I put "cost per hour watched" on a dashboard with an alert. Next time we know it in three days, not in three months.

### Many people say
"I would move to a cheaper CDN or ask for a discount." It can save money, and one day it is worth a talk. But the bill doubled at the same provider, so the price is probably not the reason. If a fault causes the extra traffic, we take the fault with us to the new provider.

### Follow-up

Would you delete the original files after encoding, to save storage?

### Follow-up answer

Normally no. When a better codec comes, I need the original to encode again. A copy of a copy looks bad. So I keep one master in archive storage, which is cheap but slow to read. First I check the contract with the creator, because it may set how long we must keep it.

## Q5 · At nine in the evening a new episode comes out for five million viewers. We have a CDN, so our storage is safe, right?

seconds: 150

### Points

- No: at nine o'clock the CDN caches are still empty
- Many edge locations ask our storage for the same piece at once
- The CDN should send one request to us and let others wait
- An extra shield cache stands between the edges and our storage
- Loads the first pieces into the CDN before nine o'clock
- Makes sure that an error or "not found" is not cached for long

### Good answer

Not automatically. A CDN protects us when it already has the file. At nine o'clock the episode is new, so every cache is empty. Now hundreds of edge locations ask our storage for the same first pieces in the same second. This is the worst moment, and it is exactly the moment that everybody watches.

First, request collapsing: if one thousand viewers ask one edge for the same piece, only one request goes to us, and the others wait for that answer. I must check that our CDN does this and that it is turned on.

Second, an origin shield. This is one more cache layer. All edges ask the shield, and only the shield asks our storage.

Third, I warm the cache. Before nine, I load the manifest and the first minutes in the common qualities to the main regions.

Fourth, errors. If someone asks at 8:59 and gets "not found", the CDN may keep that answer. So I keep errors only for a second or two.

### Many people say
"Yes, that is why we pay for a CDN. And our storage scales automatically." On a normal evening this is right. But cloud storage also has a limit for one single file, and now everybody wants the same first pieces. When it answers with errors, the players try again, and the load grows even more.

### Follow-up

What changes if it is a live cricket match and not an episode?

### Follow-up answer

I cannot load anything before, because the pieces do not exist yet. But all viewers want the same newest piece, so request collapsing and the shield matter even more. The manifest changes every few seconds, so its cache time must be very short, while each finished piece can be kept longer.

## Tips

- Separate the three money parts early: delivery, storage and encoding. Delivery is often the largest.
- Say which work happens once, like encoding, and which happens for each viewer. It shows where saving helps.
- Do not say "the CDN solves it". Say what happens when the CDN does not have the file.

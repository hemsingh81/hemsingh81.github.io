---
title: Two laptops, one folder
topic: System design
level: Architect
minutes: 25
interviewer: Manoj
role: Cloud engineer
read: sd-case-video, azs-storage, sd-consistency, sd-data-pipelines
summary: Big files, small changes, offline edits and shared links that live longer than they should.
---

## Intro

Good morning, I am Manoj, a cloud engineer. We design a product that keeps a folder equal on all devices of a company, and lets people share files. It looks finished after one week of work, and then the interesting problems begin. I will give you some of them.

## Q1 · An engineer adds one line near the start of a two gigabyte text file. We cut files into blocks of equal size and upload only blocks that changed. Still, nearly the whole file is uploaded. Why, and what helps?

seconds: 120

### Points

- The new line moves all the following bytes
- So every later block has different content
- Cuts the file where the content says it, not at fixed places
- Sends the fingerprints first, then only the unknown blocks
- Fixed blocks are fine for files that change in place
- Names the price: more work for the processor on the laptop

### Good answer

Because one new line moves everything behind it. With fixed blocks, the content of every later block is now a little different, so each fingerprint is new.

The repair is to cut by content. A small calculation runs over the bytes, and where the result has a certain pattern, we cut. If I add a line in the first block, normally only this block changes, sometimes also the next one. The next cut is found at the same words as before, so all later blocks stay equal.

Then the laptop first sends the list of fingerprints. The server answers: I don't know number three. Only this one is uploaded.

It isn't free. The laptop must read and calculate the full file, and the blocks have different sizes, which is more work for us.

So I ask what files the customers have. A virtual disk or a database file changes in place, and nothing moves. There, fixed blocks work well. For text and similar files, cutting by content wins clearly.

### Many people say

"The blocks are too big, take smaller ones." With smaller fixed blocks, there are only more of them, and every one after the new line is still different. We send the same two gigabytes in more pieces. The size is not the reason, the moving is.

### Follow-up

You ship it, and users with zip files and encrypted files see almost no gain. Is it a bug?

### Follow-up answer

Mostly not. In compressed data, one small change can change most bytes after it. A newly encrypted file looks completely different. So there are few or no equal blocks. Only a zip with many files can gain a little, when the files inside that didn't change keep their old bytes. I would measure each type and skip the calculation where it brings nothing.

## Q2 · Sarah changes the price list on a train without network. At the same time, Rohan changes it in the office. In the evening she is online again. What should our product do with the two versions?

seconds: 150

### Points

- Each upload says on which version it is based
- The server sees that the base is old and doesn't overwrite
- Never silently keeps only the newest one
- Doesn't trust the clocks of laptops
- Keeps both files and names the second clearly
- Joins automatically only for file types it really understands

### Good answer

First, we must notice it. Sarah's laptop doesn't only say "here is the file". It says "here is my change of version seven". But the server already has version eight, from Rohan, so it doesn't put her file over his.

I would never let the newest time win. Laptop clocks can be wrong. And worse, one person loses a day of work, and nobody tells them. Lost work without a message is the worst thing this product can do.

So we keep both. Rohan's version stays the main file. Sarah's becomes a second file next to it, with a clear name: "price list, conflict, Sarah, 14 March". Both get a message.

Could we join them? For simple text, often yes. For a spreadsheet, we would have to understand each cell and each formula. If we join it wrongly, the prices are wrong and nobody sees it. A visible conflict is better than an invisible mistake.

If a customer has conflicts every day, they need documents that people edit together online.

### Many people say

"Last write wins, and old versions are in the history." The history helps only somebody who knows that something is missing. Rohan sees a file with today's date and believes that his work is in it. He finds out when a customer gets the wrong price.

### Follow-up

Another case: Rohan deleted the file while Sarah was editing it offline. What wins?

### Follow-up answer

The edit. A delete can be repeated in one second, but work can't. So the file comes back with Sarah's version, and Rohan sees a short note why. The other way round, a delete that is based on an old version should also ask first: this file was changed after you last saw it.

## Q3 · A laptop was closed for three weeks. The user has eighty thousand files. How does the laptop find out what changed on the server, without comparing every file?

seconds: 150

### Points

- The server writes every change into a list with rising numbers
- The laptop remembers the last number that it has seen
- It asks for all changes after this number, in pages
- Deleted files must also be in the list
- A push message only says "look again", it carries no truth
- If the list was already shortened, compares everything once

### Good answer

The server keeps a list of changes for each shared folder. Each change gets the next number: file created, changed, moved, deleted. The laptop remembers one thing, the last number that it has worked through.

After three weeks it asks: "What came after 5,210?" It gets the changes in pages and saves the new number after each page. Eighty thousand files don't matter, only the number of changes.

Two details separate a demo from a product. First, deletes. If we simply remove the file on the server, the laptop hears nothing and keeps it. So a delete is an entry in the list like all others.

Second, we can't keep the list for ever. Perhaps we keep ninety days. If somebody comes with an older number, we say so, and the laptop compares the full folder once.

For a laptop that is online, we send a small push: "something is new". It then asks the same question with its number. If a push is lost, nothing is lost.

### Many people say

"The laptop asks for all files changed since a date." Deleted files are not in this answer, because they are gone. And with dates, two changes in the same moment or a wrong clock can make us miss one. A rising number, given in the order in which changes are saved, has no such holes.

### Follow-up

Somebody renames the top folder. It holds one million files. How many changes are in your list?

### Follow-up answer

It should be one. This works only if a file knows its parent folder by an id, and not by a text path. If each file saves its full path, one rename means a million changes, and every laptop in the company works for hours. This decision is made on the first day and is very hard to change later.

## Q4 · An outside partner had access to one folder. Anita removed it at noon, because the contract ended. At two o'clock the partner could still open a document. How can that be, and what do you promise her?

seconds: 150

### Points

- An old download link can stay valid until its end time
- The permission can be stored in a cache for some time
- The partner may have a copy on their own laptop
- Short links, given only after a fresh check of the rights
- Promises a time for the server, and is honest about copies
- Shows a list of what the partner downloaded and when

### Good answer

I see three possible reasons, and I check them in this order.

One: a download link. To save our servers, we give out signed links that go directly to the storage. The storage checks only the signature and the end time. It never asks if Anita changed her mind. If the link lives for four hours, the partner has four hours.

Two: a cache. Some server still remembers "this person may read".

Three: the partner's laptop synced the folder, so they open their own copy.

For the first two, I can promise something. Links live for a few minutes and are given only after a fresh check. The cache is cleared when rights change. Then I say: "After at most five minutes, nothing new leaves our server." And I test this regularly.

For the third, I must be honest. Our app can delete the local copy when it connects again, but it can't take back what somebody saved elsewhere.

And Anita gets a list of what the partner opened and when.

### Many people say

"Access is removed immediately, that is how permissions work." In the database, yes. But the design has links, caches and copies that never look there again. Somebody who promises "immediately" has not followed the file to its last station.

### Follow-up

Now the other direction: a user drags a file with salaries into a shared folder. Suddenly forty people can read it. Would you prevent that?

### Follow-up answer

I wouldn't forbid it, because sharing is the purpose. But at this moment the rights change, and the user thinks only about moving a file. So we ask before: "Forty people, three of them from outside, will see this file." For folders that a company marks as confidential, moving out can need a second person.

## Q5 · To save space, we store an equal block only once for all customers. A developer adds a shortcut: "If a client sends a fingerprint that we already have, it doesn't need to upload the file." It is fast. What makes you nervous?

seconds: 120

### Points

- The fingerprint alone becomes a key to the file
- Somebody who only knows it could get content they never had
- Fast upload tells that somebody else already has this file
- The client must prove that it really has the content
- Shares blocks only inside one company
- Deleting gets hard, a block can have many owners

### Good answer

The shortcut changes the meaning of the fingerprint. Before, it was a name for the content. Now it is a key. If somebody says "I have the file with this fingerprint", we believe them and put the file into their folder. But perhaps they know only the fingerprint, for example from a log. So they get a file that they never had.

There is a second, quieter leak. If the upload is finished at once, the user learns that somebody else already stores this file.

So I set two rules. We share blocks only inside one company, never between customers. We lose some saving, but the wall between customers is worth more. And also inside a company, the server asks for proof: "Send me these random parts of the file." Only somebody with the real content can answer.

There is a daily cost too. A block may belong to thirty files. When one is deleted, the block must stay. So we need careful counting before we remove anything.

### Many people say

"A strong fingerprint can't be guessed, so it is secure." True, but nobody has to guess it. Fingerprints stand in logs, in lists and in backups, because everybody thinks that they are harmless. The problem is not weak mathematics. It is that we use a name as a password.

### Follow-up

How do you delete a block that nobody seems to use any more?

### Follow-up answer

Slowly. In the same second, a new upload can begin to use this block, and then I would destroy a new file. So a block without owner is only marked. After some days, a job checks again that there is still no owner, and then removes it. A few days of extra storage is a small price for never losing a file.

## Tips

- For every feature, ask what happens to a device that was away for weeks.
- When you speak about rights, follow the file: server, cache, link, laptop.
- Put "never lose a person's work without telling them" above speed and above saved space.

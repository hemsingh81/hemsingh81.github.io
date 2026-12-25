---
title: Where should the files live?
topic: Azure and .NET
level: Senior
minutes: 25
interviewer: Anita
role: Head of IT
read: why-storage, why-sql
summary: Blob Storage, Azure Files, a disk or the database. How files get in quickly, and why the cheapest place can be the wrong one.
---

## Intro

Good morning, I am Anita, and I lead the IT department. My teams put files everywhere, and later we pay for it. I am not a developer, so please explain your choice in a way that I could repeat to my own boss.

## Q1 · An architects' office keeps two hundred thousand building plans as PDF files inside SQL Server. It works. But the database has three terabytes, and the backup needs all night. Would you move the files, and what do we lose?

seconds: 120

### Points

- Moves the files to Blob Storage, keeps the facts in SQL
- The files make backup, restore and storage expensive
- Loses the common transaction for file and row
- Writes the file first, then the row
- Moves old files in small steps and compares them

### Good answer

Yes, I would move them. A database is good at questions, such as "all plans for this street". It isn't made to carry heavy files. Now each backup takes all plans with it, also those that nobody has touched for five years. A restore would take very long too, and that is my bigger worry.

So the PDF goes to Blob Storage. In SQL Server, we keep one row for each plan: number, building, date, and the name of the file.

We lose one thing. Today, the row and the file are saved together, or not at all. With two places, one step can fail. So I save the file first and the row second. If the second step fails, we have a file that nobody knows. A small job cleans it up. The other way round, a user would click on a plan that doesn't exist.

For the old plans, a program copies some every night and compares each one. The users notice nothing.

### Many people say

"Files never belong in a database." It is a good habit, but no explanation for your boss. The reason here is a number: three terabytes in each backup. Without such a number, a move is only taste.

### Follow-up

Another system stores four thousand signatures, each only a few kilobytes. They must always fit exactly to their contract. Do you move them as well?

### Follow-up answer

No, they can stay. All together, they are smaller than one holiday video, so the backup doesn't feel them. And the signature and the contract change together. One transaction is worth a lot here. If I moved them, I would build a second place and a cleaning job, and gain nothing.

## Q2 · An old printing program can only open a network folder. So the team chose Azure Files for it, and then also for all photos of our public website. "One storage for everything is simple." Do you agree?

seconds: 120

### Points

- Azure Files is right for the old program
- Website photos belong in Blob Storage
- A blob has a web address, a share needs our server between
- Blob Storage has cheap levels for old files
- Two services are fine when each has a clear reason

### Good answer

I agree with the first half. The old program wants a folder with a drive letter, and we can't change it. Azure Files gives exactly this. We don't touch one line of the old code.

For the photos on the website, it is the wrong place. A visitor's browser speaks the language of the web. A file in Blob Storage has a web address, and a content network can keep copies near the visitor. From a network folder, our own web server must read each photo and send it. So we pay for servers that only carry pictures.

There is also the price over time. In Blob Storage, old files can move to cheaper levels by a rule. That fits photos of products that we don't sell any more.

I understand the wish for one storage. But "simple" should mean simple for five years, not for the first week. Here, two services make each part easier.

The price is that the team must know both, and set rights in both.

### Many people say

"Blob Storage for everything, it is cheaper." Then the old printing program needs a rewrite, and maybe nobody has the source code any more. The cheapest storage isn't cheap if it brings three months of work.

### Follow-up

Ten people in marketing open the photo folder every day in Windows Explorer. They rename, sort and replace pictures there. Does this change your plan?

### Follow-up answer

It changes the way in, not the end. For them, a network folder is a good tool, so they keep Azure Files as their desk. When a picture is ready, a small program copies it to Blob Storage, and the website reads only there. The visitors never touch the desk of marketing, and marketing learns nothing new.

## Q3 · We have two web servers. Users upload files to one and can't find them on the other. A developer wants to connect one Azure disk to both servers. It is technically possible. Would you do it?

seconds: 120

### Points

- A shared disk without cluster software gets damaged
- Each server thinks it is the only one writing
- Uses Blob Storage for files that the application handles
- Uses Azure Files if the code can only use paths
- A disk belongs under one machine, for example a database

### Good answer

No, please don't. Azure has shared disks, that is true. But they are made for special cluster software that agrees who may write.

Two normal web servers don't agree. Each one keeps its own notes about the disk in its memory. It believes that nobody else writes. After some time, both write into the same place, and files are broken. The bad thing is that it works in the test, with one user.

The real problem is that a file lives on one server at all. So I take it off the servers. The application writes to Blob Storage, and any server can read it. Then we can also add a third server, or lose one, and no file is missing.

If the code can only work with paths and we have no time, Azure Files is a good first step. It is made for many servers.

A disk belongs under one machine, for example under a database.

We pay with a small code change and a little more time for each access.

### Many people say

"We send each user always to the same server." Then the user finds the file, as long as this server lives. On the day when it is replaced, all its files are gone. The complaint is solved, and the problem isn't.

### Follow-up

Now it isn't a website. We must run our own SQL Server on a virtual machine, because a vendor demands it. Where do its data files go?

### Follow-up answer

Now a managed disk is right. A database changes small pieces inside large files, thousands of times a second. Blob Storage isn't made for that. One machine owns the disk, so nobody disturbs it. I'd take a fast type for the data, and I'd choose size and speed separately if the type allows it.

## Q4 · Our app for estate agents gets slow every Friday at noon. Then the agents upload twenty large photos for each house. The servers are at their limit, but our code does almost nothing with the photos. What do you change?

seconds: 150

### Points

- The servers only carry bytes from the phone to the storage
- The phone uploads directly to Blob Storage
- The server gives a link for one file and some minutes
- New files are checked before others can see them
- Uploads that break in the middle are cleaned up

### Good answer

The servers work as porters. A photo comes from the phone to our server, waits there, and goes on to the storage. We do nothing useful with it. On Friday, hundreds of photos are on this way at the same time.

I take the servers out of the way. The phone asks our API, "May I upload a photo for this house?" The API checks the user and gives back a special link. It is valid for one file and maybe fifteen minutes. With it, the phone sends the photo directly to Blob Storage. For the server, a five-megabyte photo becomes one tiny request.

I add some safety. The file goes into a closed area first. There we check that it is really a picture, that it isn't too big, and that there is no virus. Then it becomes visible. A queue in between keeps this work calm.

What is the price? The app must be changed, and an upload can break in the middle. So we clean up unfinished files.

### Many people say

"We add two servers on Fridays." It works on the next Friday. But we pay for servers that only pass data on, and with more agents we need three, and then four. The better question is why the data comes to us at all.

### Follow-up

Security has a strict rule: no storage account may be reached from the internet. The agents work with their phones, everywhere in the country. What now?

### Follow-up answer

Then the direct way is closed, and I talk to security. One idea is a separate account only for uploads, with nothing else in it. If they still say no, the upload goes through one protected entrance, such as Front Door, or through our API with enough servers. That costs more. I'd show them the price of the rule and let them decide.

## Q5 · We must keep medical scans for ten years. The archive level of Blob Storage has the lowest price for each gigabyte. About once a week, a doctor needs an old scan within the hour. A colleague says, "Archive, of course." Do you agree?

seconds: 120

### Points

- An archived file is offline and must be brought back first
- Even the fast way back gives no promise for one hour
- Chooses the Cold level, which answers at once
- Compares the price for storing with the price for reading
- Archive also doesn't work with every copy plan

### Good answer

No, because of the one hour.

A file in the archive is offline. Nobody can open it. First we ask to bring it back, and that can take up to fifteen hours. There is a faster way for more money. It may need less than an hour, but nobody promises it. For a doctor with a patient, "maybe" isn't enough.

So I choose the level called Cold. Storing is a bit more expensive than in the archive, but a scan opens at once. Reading costs extra there, but one scan a week is very little.

There is a second trap. The archive can't be combined with the plans that keep copies in several zones. If the hospital wants this protection, archive is out for this reason too. I'd check the current documentation, because such rules change.

And ten years is a promise. So I also set a rule that nobody can delete or change a scan before the end, not even an administrator.

For your boss: we pay a little more, so that a doctor never waits until tomorrow.

### Many people say

"Archive, and the doctors must order one day before." Maybe that is possible, but then ask the doctors, not the price list. The colleague saw "ten years" and stopped reading. The word that decides is "hour".

### Follow-up

Now the scans are only for an auditor. The auditor comes at most once a year and tells us two weeks before. What do you choose?

### Follow-up answer

Now the archive is right. We have two weeks, and bringing the files back needs hours or a day. I choose a copy plan that works with it, so perhaps one more copy in a second region. I note one cost: files that are deleted or moved too early are charged for a minimum time. For ten years, this doesn't matter.

## Tips

- First ask who reads the file, and how fast. Then talk about the price.
- Say what you lose when file and row live in two places.
- Explain it once in one simple sentence, as if for a manager.

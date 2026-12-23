---
title: Forty thousand files and one honest answer
topic: AI
level: Senior
minutes: 25
interviewer: Nisha
role: Data engineer
read: rag-ingestion, rag-chunking
summary: Getting documents ready for RAG when tables break, scans lie, deleted files stay and access rights change.
---

## Intro

Hi, I'm Nisha, a data engineer. When an AI assistant gives bad answers, people look at the model, and I look at the documents. Most of my work is there. So today we talk about the part before the question: how files get into the system, and how they get out again.

## Q1 · A client gives you a shared drive with forty thousand documents and says, "Load everything, the AI will sort it out." What do you do in the first week?

seconds: 90

### Points

- Says no to loading everything, and explains why
- Collects the real questions that people will ask
- Opens a sample of files by hand
- Counts types, ages, copies and drafts
- Finds a responsible person for each folder
- Starts with one small area that has an owner

### Good answer

I don't load everything. The assistant can't know that "Price list final 2" is older than "Price list new". It finds both and picks one.

In the first week I do three things. First, I ask the users for their fifty most common questions. They tell me which documents we need. Often it's a few hundred files and not forty thousand.

Second, I look at the drive. A small script counts the file types, the dates and exact copies. Then I open a hundred files myself. I see scans, empty templates, drafts, and files with a password.

Third, for each folder I ask: who says that this is correct today? If nobody can answer, the folder stays out. This is the most useful question of the week.

Then I start with one area that has an owner, for example the warranty rules.

The price is that the assistant sometimes says "I don't have this". For me that's better than a confident answer from a draft.

### Many people say

"First we load all of it, and we clean up later when we see problems." The problem is that users see them first. After three wrong answers they stop asking, and a clean-up later doesn't bring them back.

### Follow-up

The client insists: all documents must be findable on the first day. What do you offer?

### Follow-up answer

Two levels. All files are in a normal search, where people get a list and judge themselves. Only checked folders are used for written answers. So nothing is hidden, but the assistant speaks only from sources with an owner. Each month we move more folders to the checked side.

## Q2 · A factory has a price list for pumps as a PDF, one table over three pages. The assistant gives a customer the weight of pump B, but it is the weight of pump C. The number is in the file. Where did it go wrong?

seconds: 120

### Points

- Looks at the extracted text first, not at the model
- Says a PDF often stores places of words, not rows and columns
- The header is only on the first page, so later pages lose it
- Uses a tool that understands the layout of tables
- Repeats the header, or writes each row as a full sentence
- Puts exact numbers in a database if they exist there

### Good answer

I open the text that we stored for this page. The mistake is probably already there.

A PDF often doesn't know that it has a table. It only knows: print "42" at this place. A simple text tool then reads line by line, and values slide into the wrong row. The page looks perfect, but the text is mixed.

The second trap is the page break. The header, with "weight in kilos", is only on page one. The chunk from page three has only numbers, so the model must guess what they mean.

So I use a tool that recognises the layout and gives me real rows and columns. Then I give every chunk the header again. Or I write each row as a sentence: "Pump B, weight 42 kilos, power 3 kilowatts."

And I ask one more question: where does this price list come from? Probably from a product database. Then the assistant should ask the database for the number and use the PDF only for the text.

### Many people say

"The model has hallucinated, so we need a better model." The model read what we gave it. If the row was already broken in the stored text, the best model gives the same wrong weight, only in a nicer sentence.

### Follow-up

You have three thousand such PDFs. How do you find broken tables without reading them all?

### Follow-up answer

With simple checks in code. Does each row have the same number of cells as the header? Is a weight a number, and between one gram and ten tons? Are there tables with only one column? Files that fail go on a list for a person. And I compare thirty good ones by hand, to test my checks.

## Q3 · We have old scanned contracts. The usual text recognition makes many mistakes on bad pages. A developer replaces it with a vision model, and now every page reads perfectly. Are you happy?

seconds: 120

### Points

- Is careful: a perfect text can be a wrong text
- Old tools show their errors as broken words
- A vision model can fill an unreadable place with a likely word
- Compares names, dates and amounts with a hand-checked sample
- Uses two methods and looks where they differ
- Marks unreadable places and shows the picture next to the answer

### Good answer

Not yet. The text is easier to read, but is it more correct?

The old tool makes ugly mistakes. It writes "l0 d@ys", and I see at once that something is wrong. A vision model makes beautiful mistakes. If a stain covers the number, it can write "30 days", because contracts often say that. Nobody notices it.

So I test it. People type a sample of a hundred pages by hand, with many bad ones. Then I compare, and I count mistakes in names, dates and amounts separately. A wrong comma is fine, a wrong year isn't.

In production, both methods read the page. Where they differ on a number, a person looks. I also tell the vision model to write "not readable" and never to guess, and I check in the sample if it obeys.

And the user always gets the picture of the page next to the answer. For a contract, the scan is the truth, and our text only helps to find it.

### Many people say

"The new text has no strange characters, so the quality is better." We only lost the warning signs. A mistake that looks like a mistake is less dangerous than one that looks like a normal contract.

### Follow-up

There are two million pages, and reading twice is too slow. What do you do?

### Follow-up answer

I sort first. A cheap check looks at the picture: is it sharp, straight, printed? Clean pages are read once with the simple tool. Bad pages and pages with amounts are read twice. Old contracts that nobody opens get only a title and a date first, so people can find them. The full text is read when someone needs it.

## Q4 · The HR team deleted an old travel policy two months ago. Our assistant still quotes it. The nightly import has been green every night. How is that possible?

seconds: 120

### Points

- The import looks for new and changed files, not for missing ones
- A deleted file simply never appears, so nothing fails
- Compares the full list of the source with our index
- Removes all chunks by the document id, also from caches
- Knows a shorter new version can leave old chunks behind
- Stops if suddenly very many files seem to be deleted

### Good answer

The job asks each night: what is new or changed? A deleted file is neither. So the job has nothing to do and is green.

First, I remove the policy by hand: all its chunks, and cached answers that used it.

Then I repair the import. If the source can tell us about deletions, I use that. Also, once a day I take the full list of file ids in the source and compare it with the ids in our index. What is only on our side gets removed.

There is a similar problem. A document had twelve chunks, and the new version has eight. If I only overwrite one to eight, the old chunks nine to twelve stay and still answer questions. So I always replace all chunks of a document together.

And one safety rule. If the source is down and sends an empty list, my job would delete everything. So if more than, for example, five percent disappear in one night, it stops and asks a person.

### Many people say

"We build the whole index new every night, then it is always right." For two thousand files that's a good and simple answer. For two million it costs a lot, and with an empty source you get an empty assistant in the morning.

### Follow-up

Legal says the old policy must stay available for old cases. Do you still delete it?

### Follow-up answer

Then I don't delete it, I give it dates: valid from, valid until. The normal search uses only what is valid today. If someone asks about a trip from last year, we search with that date. The answer must then say it clearly: "This was the rule until March."

## Q5 · With each document, we store the names of the people who may read it, and every search uses this list. Security is happy. Where will this go wrong first?

seconds: 120

### Points

- People change teams, but the stored list stays as it was
- Changing rights often doesn't change the file, so the import skips it
- Stores groups, not names of people
- Asks for the user's groups at the moment of the question
- Reads changes of rights separately and often
- Asks the source again before it shows very sensitive files

### Good answer

It goes wrong when somebody moves. Radha changes from finance to sales on Monday. No document has changed, so our import does nothing. In our index, her name is still on two thousand finance files.

So I don't store names, I store groups, like "finance team". When Radha asks a question, we look up her groups in this moment. On Monday she isn't in finance anymore, and the files are gone for her, without touching the index.

Many teams miss a second problem. Someone removes a group from a folder. In many systems, this doesn't change the date of the files. An import that looks only at changed files never sees it. So I read changes of rights in their own job, every few minutes, and compare everything once a night.

There is still a short delay. For salary or board papers, I ask the source system again before I use the text: "May this user open this file now?"

### Many people say

"The rights are stored with the chunk and the filter is in the query, so it's safe." The filter is right, but it works with an old list. Rights change without the documents, and this is exactly what a document import doesn't notice.

### Follow-up

A file has no rights stored, because the source gave an error. What should happen?

### Follow-up answer

Nobody sees it. No information means no access, never "open for all". The file goes on a list, and the job tries again. I also watch the length of this list. If it jumps from ten to three thousand files, the source has a problem, and users will soon ask why answers are missing.

## Tips

- When an answer is wrong, say that you first read the stored text, before you talk about the model.
- For each document, name three things: its owner, its valid dates and its readers.
- Always speak about deleting as well as loading. Few candidates do it.

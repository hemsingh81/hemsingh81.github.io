---
title: SQL in your first job
topic: Data
level: Junior
minutes: 25
interviewer: Nisha
role: Data engineer
read: db-indexing, db-concurrency
summary: Totals that are too high, rows that vanish, double emails, and an update that only you can see.
---

## Intro

Hi, I am Nisha, and I work with databases all day. Please don't worry, I don't want you to remember every SQL command. I will show you five small situations that happen to every beginner, and also to people with ten years of experience. Tell me what you think, step by step.

## Q1 · You join orders with their payments and add up the order amounts. The query runs without an error, but the total is much too high. What has probably happened?

seconds: 90

### Points

- A join gives one row for each matching pair
- An order with two payments appears two times
- So its amount is counted two times
- Finds it by counting the rows before and after the join
- Adds up the payments per order first, then joins
- Uses EXISTS when only yes or no is needed

### Good answer

I think some orders have more than one payment. A join gives one row for each pair that fits. If order 7 costs 1,000 rupees and was paid in two parts, I get two rows for order 7. Each row has the full 1,000. So the sum says 2,000.

I check it with a count. The orders table has 500 rows, and after the join I have 620. That tells me that the join has multiplied some of them.

The clean way is to make both sides fit first. I group the payments by order, so I have one row per order with the paid sum. Then I join this with the orders, and every order appears once.

If I only want to know which orders have a payment, I don't need a join. I use EXISTS. It only asks yes or no, and it can't multiply rows.

Today I ask before every join: how many rows on the other side can fit to one of mine?

### Many people say

"I would write DISTINCT, then the doubles are gone." With a sum of distinct amounts, two different orders of 1,000 rupees are counted only once. So the total was too high, and now it is too low. The cause, the join, is still there.

### Follow-up

Some orders have no payment at all. What does your query show for them?

### Follow-up answer

With a normal join they disappear, because there is no partner. If I want all orders, I use a left join. Then the order stays, and the paid sum is NULL, which means "nothing known here". For the report I turn it into zero with COALESCE. If they belong in the total, the person who asked must decide.

## Q2 · A library has one hundred members. You ask for those who live in Pune and get forty. You ask for those who don't live in Pune and get forty-five. Where are the other fifteen?

seconds: 90

### Points

- For fifteen members, the city is empty, it is NULL
- NULL means "unknown", not an empty text and not zero
- A comparison with NULL is neither true nor false
- WHERE keeps only rows where the condition is true
- Uses IS NULL to find them, never "= NULL"
- Asks what the report should do with unknown cities

### Good answer

I think that these fifteen members have no city in the table. The value is NULL, and in SQL this means "we don't know".

Now the database asks for each member: is the city different from Pune? For a member in Delhi, the answer is yes. For an unknown city, the answer is not yes and not no. It is "unknown". And WHERE keeps a row only when the answer is a clear yes. So these members are in neither of the two lists.

I find them with "city IS NULL". If I write "city = NULL", I get no rows at all, because this answer is also unknown.

What the right result is depends on the question. If we send a letter to everybody outside Pune, we can't write to an unknown address. If we count members, I show three lines: Pune, other cities, unknown.

And I would ask if a member may exist without a city. If not, the column should be NOT NULL from the start.

### Many people say

"Somebody must have deleted fifteen members between the two queries." It is good to think of changes, but here it happens every time. When two opposite questions together don't give the total, the first idea should be NULL.

### Follow-up

You count the members with COUNT(*) and also with COUNT(city). Do you get the same number?

### Follow-up answer

No. COUNT with a star counts all rows, so I get one hundred. COUNT of the city counts only rows where the city is known, so I get eighty-five. The average works the same way: it ignores the unknown values. This is often what I want, but I should know it, because the result can look better than the truth.

## Q3 · The head of a school wants a list of all teachers with their classes this year. Teachers without a class must be on it too. You use a left join, but they are missing. What do you check first?

seconds: 120

### Points

- Checks if the year is filtered in the WHERE part
- A left join gives NULL for teachers without a class
- The filter on the year then removes exactly these rows
- Moves the year condition into the ON part of the join
- ON decides what fits, WHERE decides what stays
- Tests it with one teacher who has no class

### Good answer

I look at where I wrote the condition for the year.

The left join itself is right. It keeps all teachers. When a teacher has no class, the columns of the class are filled with NULL. But then comes the WHERE part, and it says: the year must be 2026. For a teacher without a class, the year is NULL. That isn't 2026, so the row goes away. My left join has become a normal join.

The repair is small. I move the condition for the year up into the ON part of the join. Now it means: look for classes of this year for each teacher. If there is none, the teacher still stays, with empty columns.

I remember it like this. ON decides which rows fit together. WHERE decides which rows stay at the end.

To test it, I take one teacher who has no class this year, and I look for this name in the result.

### Many people say

"Then I would try a right join or a full join." Changing the kind of join until the list looks good is guessing. The join was correct. The row was there, and the filter after it threw it away.

### Follow-up

Now they want only the teachers who have no class this year. How do you change the query?

### Follow-up answer

I keep the left join with the year in the ON part, and in WHERE I ask for rows where the id of the class IS NULL. These are the teachers without a partner. Another way is NOT EXISTS: teachers for whom no class of this year exists. I like it, because it reads like the question.

## Q4 · Our sign-up code first looks if the email already exists. Only if not, it inserts the new user. After a busy Monday, twelve emails are in the table twice. How is this possible, and what do you change?

seconds: 120

### Points

- Two requests look at the same time, both find nothing
- Then both insert, and the check didn't help
- A double click or a slow page makes this happen
- Adds a unique rule on the email in the database
- The code handles the error with a friendly message
- Cleans the twelve doubles before adding the rule

### Good answer

There is a small moment between the look and the insert. A person clicks twice, because the page is slow. Request one looks: no such email. Request two looks, a few milliseconds later: also no such email. Then both insert, and we have two rows.

I can't solve this safely in the code, because our app runs on several servers, and they don't know each other. The place that sees everything is the database. So I add a unique constraint on the email. Then the second insert fails, whatever the code does.

The code must be ready for this. It catches this special error and says, "This email is already registered, please log in."

Before I can add the rule, I must clean the twelve doubles. I don't just delete one of each. Perhaps one of the two has orders, so I look and move them first.

The first look stays in the code, for a nice early message.

### Many people say

"I would make the button grey after the first click." That is good for the user and stops many doubles. But a phone can send the same request again by itself, and another program can also insert. Only the database sees every way in.

### Follow-up

Now you find "Raju@mail.example" and "raju@mail.example" as two users. The unique rule is there. Why did it not help?

### Follow-up answer

For many databases, big and small letters are different, so these are two different texts. I decide on one form. I save the email always in small letters, or I make the unique rule on the small-letter version. The search must use the same form. First I check for such pairs, because the new rule fails while they exist.

## Q5 · You change a price in your SQL window, and you see the new price. Your colleague still sees the old one. When they try to change the same product, their window hangs. Is the database broken?

seconds: 120

### Points

- No, there is an open transaction in your window
- Before the commit, only you see your change
- The changed row is locked, so the colleague must wait
- COMMIT makes it visible for all, ROLLBACK takes it back
- A transaction means all steps together or none
- Never leave a window with an open transaction

### Good answer

The database is fine. I have forgotten something: the commit.

My window has started a transaction. Inside it, I see my own change. For all others, it doesn't exist yet, because I could still take it back. So my colleague sees the old price, and that is correct. In some databases, with other settings, even their reading would wait.

And why do they hang? I have changed this row, so it is locked for me. If a second person wants to change it, they must wait for me. When I write COMMIT, the new price is visible for everybody, and the colleague can continue. When I write ROLLBACK, the old price stays.

The reason for transactions is work with more than one step. If I move money, I take 500 from one account and add 500 to another. Both must happen, or none. Without a transaction, a crash between the two steps loses the money.

So I open a transaction, check the result, and close it at once.

### Many people say

"The colleague must refresh, or their tool has an old cache." A refresh will show the old price again, because for them it is still the true one. The window that hangs is the second sign: something is locked, and somebody has not finished.

### Follow-up

Your colleague's tool never asks for a commit, and still everybody sees their changes at once. How is this possible?

### Follow-up answer

Their tool uses auto-commit. Each single statement is its own small transaction and is saved at once. That is comfortable, but there is no way back. So before a change by hand, I start a transaction myself, look at the number of changed rows, and only then commit. If it says 4,000 and not one, I roll back.

## Tips

- Say aloud how many rows you expect. Then a wrong join shows itself.
- When rows are missing, think of NULL and of the filter after the join.
- You may say "I would test this with three rows". It is a very good answer for a junior.

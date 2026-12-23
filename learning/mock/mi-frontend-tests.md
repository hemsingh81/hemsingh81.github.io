---
title: Six hundred green tests, one broken checkout
topic: Frontend
level: Senior
minutes: 25
interviewer: Swati
role: Test engineer
read: react-testing, ng-testing
summary: What to test first, tests that break for nothing, waiting without sleep, a fake server that lies, and pictures nobody looks at.
---

## Intro

Hi, I am Swati, and I work on testing. I have seen projects with thousands of tests where nobody trusted the result. So I will not ask how many tests you write. I will ask which ones you would keep.

## Q1 · You join a web shop that has no frontend tests at all, and it releases every two weeks. You have time for three tests in the first week. Which three?

seconds: 90

### Points

- Asks what costs the most when it breaks
- First test: find a product, put it in the cart, pay
- Uses a real browser, because it protects many parts at once
- Looks at the last faults in production for the next tests
- Later puts rules with many cases into small, fast tests

### Good answer

I start with the question: what must never be broken on Monday morning? In a shop, it is buying.

So test one is in a real browser: search a product, put it in the cart, pay with the test card. It touches nearly everything. It is slow, and it doesn't tell me exactly what is wrong. But with no tests at all, it gives the most protection for one day of work.

Test two is the login and the order history, because customers call us when this fails.

For test three, I look at the last ten faults from production. Perhaps the discount calculation was wrong four times. Then I write a small, fast test for this function, with all the strange cases: zero, two discounts, a return.

I would not start with a test for each small component.

Later I turn it around: a few browser tests for the important ways, and many fast tests for rules and parts of pages.

### Many people say

"I start with unit tests for all components, because this is the base of the test pyramid." The pyramid shows how a healthy project looks in the end. It doesn't say what helps most in week one, when nothing is protected.

### Follow-up

Three months later you have forty browser tests. They need fifty minutes, so developers don't wait for them any more. What do you do?

### Follow-up answer

I look at what each one really proves. Many check a rule, for example ten kinds of wrong address. These move down to fast tests of one form. Perhaps eight real journeys stay. They run at the same time, on several machines, before the release. The developer gets an answer in ten minutes, and waits for it again.

## Q2 · The team replaced the old button with a new one. Users see no difference, and everything works. But one hundred and forty tests fail. What does this tell you about the tests?

seconds: 120

### Points

- The tests know the inside of the page, not the behaviour
- They look for CSS classes or the order of elements
- Finds elements like a user: by role, label and text
- If a role is not found, it can be a real accessibility fault
- Repairs tests when they are touched, the worst ones first

### Good answer

It tells me that the tests check how the page is built and not what it does. Probably they look for a CSS class, or "the second div in the form". The user doesn't know these things. So a harmless change breaks one hundred and forty tests, and people learn to repair tests without thinking.

I write the test like a user speaks: find the button with the name "Save", press it, and see the text "Your address is saved". With this, the new button changes nothing.

There is a bonus that many people don't know. If the test can't find a button with this name, perhaps it is only a div with a click. Then a screen reader can't find it either. So the red test shows a real fault.

For things without a good name, I use a test id. It is better than a class, but it proves less.

I don't rewrite everything now. I repair these tests with one common helper, and new ones follow the new rule.

### Many people say

"That's normal, a test must be changed when the code changes." A test should change when the behaviour changes. Here the behaviour is the same. If tests are red for no reason each week, nobody looks when they are red for a good reason.

### Follow-up

Our page exists in Hindi and English, and the texts change often. Your tests look for the text "Save". Is it still a good idea?

### Follow-up answer

Yes, but I fix the language in the test, for example English. Or it reads the text from the language file of the page, so a new wording breaks nothing. Then I need another small check: does every text exist in both languages? A simple script can do this.

## Q3 · One test waits three seconds and then checks the table. On the build server it still fails sometimes. A colleague wants to wait ten seconds. What do you suggest?

seconds: 120

### Points

- A fixed time is always too short or too long
- Waits for the thing itself, for example the first row
- The time limit is only the end, when nothing comes
- Finds out why it is slow sometimes, it can be a real fault
- Controls time and answers in the test, no real services

### Good answer

I would remove the fixed time, not make it longer. Three seconds is too short on a bad day and too long on a good day. With ten seconds and two hundred such tests, we wait more than half an hour for nothing.

I wait for what the user waits for: the row with the order is visible. The test tool looks again and again. If the row comes quickly, the test goes on at once. The limit, maybe ten seconds, is only for the bad case.

Then I ask why it sometimes needs more than three seconds. Often the test uses a shared server or depends on data from another test. I give each test its own data, and in component tests a fake answer.

But sometimes the fault is real. For example, the button can be pressed before the page is ready, and the click is lost. A slow build server finds this better than my fast computer. So before I make a test quiet, I want to know which of the two it is.

### Many people say

"I switch on three retries, then it is green." The build is green, and the pain is gone. But if one of three customers loses the first click, the retry has hidden exactly this fault. Retries need a list that somebody reads.

### Follow-up

Now you must test that an error message does not appear after saving. How do you wait for something that never comes?

### Follow-up answer

This is a trap. If I check directly after the click, there is no message yet, and the test is always green. So I first wait for a sign that the save is finished, for example the text "Saved". Then I check that no error is there. And once I break the code on purpose, to see that the test can become red.

## Q4 · All six hundred frontend tests are green. After the release, the checkout shows an empty price. The backend had renamed "total" to "amount", but our fake server in the tests still sends "total". How do you prevent this?

seconds: 150

### Points

- The fake server and the real one went different ways
- Makes types and fake answers from the API description
- The build fails when the backend changes this description
- Types are gone at run time, so it checks important answers
- A few tests run against the real backend

### Good answer

Somebody wrote the fake answers by hand, and nobody told them about the change.

I don't remove the fake server. It is fast, and it can play errors that are hard to get. But it must have the same source as the real one. The backend has a description of its API, for example an OpenAPI file. From this file we generate the types and check the fake answers. If "total" becomes "amount", our build is red before the release.

In the backend, the build also compares the new description with the old one. Removing a field is then a decision and not an accident.

TypeScript alone is not enough. At run time, the types are gone. So for the price I check the real answer when it arrives. If the field is missing, I show an error and write a log. An empty price in a checkout is the worst choice.

And three or four tests buy something in a test system with the real backend.

### Many people say

"The backend team must tell us about changes." Of course they should. But this depends on one person remembering one message. The next change comes in a busy week, and we have the same empty price again.

### Follow-up

Then why not run all six hundred tests against the real backend? It would be the truth.

### Follow-up answer

It would be slow, and red for many other reasons: a server restarts, or somebody changed the test data. Then nobody believes the result. I also can't easily make a payment service answer with an error. So most tests use the checked fakes, and a few journeys use the real system. Each kind does what it can do best.

## Q5 · We take a picture of every page and compare it with the old picture. Each week forty pictures are different, and somebody presses "Accept all" after one minute. Would you keep these tests?

seconds: 120

### Points

- Today they protect nothing, because nobody looks
- Most differences are noise: dates, fonts, movement
- Fixes data and time, and makes pictures on one same machine
- Fewer pictures: shared parts and a few important pages
- Every difference is looked at in the pull request that made it

### Good answer

Not like this. A test that everybody accepts without looking is work without protection. But the idea is good. A normal test doesn't see that the pay button lies behind the footer. A picture does.

So first I remove the noise. Forty differences are probably not forty faults. The date of today is on the page, an animation is in another moment, or the letters look different because my computer and the build server draw fonts in their own way. I use fixed data, a fixed time and no animation, and all pictures come from the same container image.

Then I take fewer pictures. Not three hundred pages, but the shared parts, like button, table and dialog, and maybe five important pages, each on a phone and on a computer.

And the right moment is important. The difference is shown in the pull request, to the person who made the change. This person knows if it is on purpose.

If we still accept without looking after two months, I delete them.

### Many people say

"I allow a difference of five percent, then it is quiet." The noise goes away, but so do real faults. A missing button is much less than five percent of the page. It is better to remove the reason for the noise.

### Follow-up

Next month the company gets a new main colour. All pictures will be different, and that is correct. How do you handle this day?

### Follow-up answer

I make this change alone, in one pull request with nothing else in it. The designer looks at the shared parts, perhaps twenty pictures, and not at every page. Then we accept the new ones together. If a colleague mixes the new colour with another change on this day, a real fault can hide between all the differences.

## Tips

- For each test, say what it protects and who looks when it is red.
- Say "I wait for the thing, not for the time". Then explain the trap with things that must not appear.
- It is fine to delete a test in an interview answer. Give the reason.

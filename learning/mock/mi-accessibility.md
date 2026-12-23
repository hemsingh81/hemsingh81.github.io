---
title: The customer who can't use a mouse
topic: Frontend
level: Senior
minutes: 25
interviewer: Pooja
role: Frontend developer
read: ng-a11y-i18n, react-a11y-design-system
summary: A quick check by hand, a dropdown of our own, messages nobody hears, a team without time, and a perfect score that lies.
---

## Intro

Hi, I am Pooja. Accessibility means that everybody can use our page, also people who can't see well, or can't use a mouse. I care about it a lot, and I know that projects have little time. So I am interested in what you would really do.

## Q1 · You have thirty minutes and no special tools. Tell me how you check if people with a disability can buy a ticket on our page.

seconds: 90

### Points

- Tests one full journey, from search to payment
- Puts the mouse away and uses only the keyboard
- Checks that the focus is always visible and never stuck
- Makes the page four times bigger and looks for lost parts
- Turns on the screen reader that the computer already has

### Good answer

I take one full journey, buying a ticket, and not all pages a little.

First I put the mouse away. With Tab, Enter, Space, Escape and the arrow keys, I try to buy a ticket. Can I always see where I am? Can I open the calendar and close it? This finds the worst problems in ten minutes.

Then I make the page bigger, up to 400 percent. Many people don't expect this test, but a lot of users with weak eyes work like this. The page should become one column, like on a phone. Often a fixed bar now hides half of the screen.

Then I look at the colours. Is a wrong field marked only in red? Is grey text readable?

For the last ten minutes, I turn on the screen reader of the computer. I listen to the form: does every field say its name?

I write down only what stops the purchase. The rest comes later.

### Many people say

"I check that all images have an alternative text." This is useful, and it is the best-known rule. But a missing text on a photo rarely stops a purchase. A calendar that doesn't open with the keyboard stops it every time.

### Follow-up

You found nine problems, and you may repair only two before Friday. How do you choose?

### Follow-up answer

I ask two questions: does it stop the person completely, and does everybody pass this point? A payment button that can't be reached is first. Low contrast in the footer is last. Then I look at shared parts. If one repair in the common button component helps forty pages, I take it.

## Q2 · Our designer wants a dropdown with small pictures, and the normal select of the browser doesn't fit. Do you build your own?

seconds: 120

### Points

- Asks first if a simpler control does the job
- With few choices, radio buttons with pictures are easier
- A self-made dropdown needs keyboard, focus and screen reader support
- A role alone only makes a promise, it adds no behaviour
- Takes a tested library and gives it our own look

### Good answer

I try hard not to. My first question is: how many choices are there? If there are five, I show them as radio buttons with pictures. The browser does all the keyboard work, and the user sees all choices at once.

If there are many, I take a tested library that has no look of its own, and we add our design. For Angular or React, there are good ones.

I tell the designer why. A normal select can do much more than people think. It opens with the keyboard. Typing a letter jumps to the entry. Escape closes it, and the focus goes back. A screen reader says "three of twelve". We would have to build all of this. Some newer browsers can also show pictures in a normal select, so I check the current support.

A frequent mistake is to write a role on a div. The role tells the screen reader "this is a list to choose from". But no key works. That is a false promise, and it is worse than a simple list.

### Many people say

"I build a div with a click handler and add the ARIA attributes." ARIA gives names and roles for screen readers. It never adds behaviour. So the dropdown is announced correctly, and still nobody can open it with the keyboard.

### Follow-up

Now the list has three thousand cities. Is your choice still right?

### Follow-up answer

No, nobody can search in such a list. I use a text field with suggestions, from the same tested library. The user types three letters and gets ten cities. A screen reader must hear how many results there are, for example "ten cities found". I also accept text without a click, because some people only type.

## Q3 · A blind customer writes to us: "I press Send, and nothing happens." In reality, a red message appears at the top of the form. What is missing?

seconds: 120

### Points

- The message is only visible, and the screen reader says nothing
- Moves the focus to the message or the first wrong field
- Connects each error text with its field
- Says the error in words, not only with red colour
- A live area must be on the page before its text changes

### Good answer

For us something happens. For the customer it is silent. The screen reader reads the place where the focus is, and the focus is still on the button. Nobody told it that something changed at the top.

I do three things. After Send, I move the focus to a short summary at the top: "Two fields need your help", with links to the fields. In a short form, I move the focus directly to the first wrong field.

Then each error text is connected with its field. When the customer comes to the field, they hear: "Email, wrong, please add the part after the at sign". Red alone says nothing to people who don't see red well.

For small messages where I don't want to move the focus, like "saved", I use a live area. The screen reader reads it when the text changes. The trap is: the empty area must already be on the page. If I add the area together with its text, many screen readers stay silent.

### Many people say

"I add role alert to the message." It can help, and sometimes it is enough. But the customer hears one sentence and still doesn't know where the wrong field is. And they can't hear it a second time in an easy way.

### Follow-up

The errors are fine now. After a correct Send, our app shows the next page without a real page load. Again the customer says, "Nothing happens." Why?

### Follow-up answer

With a real page load, the screen reader starts to read the new page. In a single-page app, only the content changes, so it says nothing. After each change of page, I set a new page title and move the focus to the main heading. I do it once in the router, so all pages get it.

## Q4 · The product manager says, "We have no blind users. Our numbers show nobody. Let us do accessibility after the release." How do you answer?

seconds: 120

### Points

- Numbers normally don't show who uses a screen reader
- People who can't use the page leave, so nobody sees them
- It helps many more people: broken arm, sun, old eyes
- Doing it in shared parts now is cheaper than later
- Offers a small plan for this release, not everything

### Good answer

First, the numbers can't show it. A browser doesn't tell us that a screen reader is running. And if somebody can't buy, they leave. So "nobody" can also mean that we lost them all.

Second, it is not only about blind people. Think of a person with a broken arm, somebody in bright sun, or a father of seventy with weak eyes.

Third, the law. Many countries have rules for public services and shops. Our legal team can say which one is true for us.

Then I make it small. I don't ask for three months. I ask for one thing now: the ticket purchase must work with the keyboard, and our ten shared parts, like button, field and dialog, must be right. Each page that is built with them gets it for free. If we wait, we repair the same dialog in sixty places.

And I invite the product manager to try the page for five minutes without a mouse. This often helps more than my arguments.

### Many people say

"It is the law, so we must do it." Perhaps this is true, but it ends the talk, and the team does only the minimum. The candidate also often can't say which law. People do better work when they understand who is helped.

### Follow-up

The manager agrees. But an outside check now brings one hundred and forty findings, and the release is in two weeks. What is your plan?

### Follow-up answer

I group them. One hundred and forty findings are often ten causes, because the same button is on every page. I repair the causes in shared parts first, then everything that stops the purchase. For the rest I write an honest list with dates, and a way for customers to get help. Then we test again with a real user.

## Q5 · The automatic check gives our page 100 points and finds no error. The same day, a customer who uses only the keyboard can't finish the payment. How can both be true?

seconds: 120

### Points

- A tool sees the code, it does not use the page
- It finds that a text exists, not that it helps
- It can't judge the order of focus or a closed dialog
- Tools find only a part, so people must test too
- Keeps the tool, because it stops simple mistakes early

### Good answer

The tool reads the code of one page at one moment. It doesn't buy anything. It can see that a picture has a text. It can't know that the text is "image 47". It sees that a button has a name. It can't know that the button is a div which doesn't answer to the Enter key.

In our case, perhaps the payment window opens, but the focus stays behind it. The customer presses Tab and walks through the page below. Each element alone is correct, so the tool gives 100 points.

The tool also checks only what is open. The payment window was closed when it ran, so nobody looked inside.

I still keep it. It finds missing labels and bad contrast in seconds, on each pull request. But I say what the number means: "no simple mistakes found on this page".

Then I add two things. A browser test does the purchase with the keyboard only. And before a big release, a person tests with a screen reader, ideally a real user.

### Many people say

"Then the customer has an old browser or does something wrong." We believe the green number more than the person. A complaint from a real user is the better test, and it costs us nothing except listening.

### Follow-up

You build the test that buys a ticket with the keyboard. What does it check after each step?

### Follow-up answer

It checks where the focus is. After opening the payment window, the focus is inside it. With Tab it stays inside. Escape closes the window, and the focus is back on the button that opened it. In the end, the purchase is done. These checks find the faults that a scan of the code never sees.

## Tips

- Always name a person and a task: "somebody with one hand wants to pay". It is stronger than a rule number.
- Say native element first, tested library second, own component last.
- Be honest about tools: they help each day, and they don't replace a test by a person.

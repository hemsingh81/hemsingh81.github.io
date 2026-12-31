LabFilm.kit("py-tests", `
# py-tests | ⚖️ | A stone that weighs / exactly one kilo
@title ⚖️ 🪨 ❓
- A program runs every morning, without any error. Is it right? {hop 1}
@stall
p: Every morning, I put this stone on my scales. {table ⚖️🪨}
j: Why? Who buys a stone?
p: Nobody. But I know that it weighs one kilo. If the scales say two, I don't sell any sugar! {sign 🪨 I know the answer}
@scene desk | Suresh, keeps the room ; Nisha, on the phone from a hill
Suresh: My new program leaves out everything that's fetched. It runs! {table ☎️💻}
Nisha: And how do you know that it's right?
Suresh: I've counted. 47 things. {sign ✅ 47 things}
Nisha: For today. And tomorrow? {look suresh}
@map a 📖 Book here > b ⚙️ Program > c 📋 List
- On Friday, somebody writes behind a book: not fetched yet. {a>b}
- The program finds the word fetched, and leaves the book out. {no b} {cut b>c}
@scene desk | Suresh, keeps the room ; Radha, on her way to a wedding
Radha: Is my book still there? My bus leaves at half past eight.
- It isn't on the list. And nothing on the screen is red. {dark}
Suresh: One moment. I'll look into the file myself. {dark off} {hop suresh}
@decide The book is safe, the program isn't | 🪨
- Now you. What does Suresh do first?
A Repair the line at once = It's quick. But will it stay repaired? C is better: first a test.
B Go back to the old program = Then nobody knows what's been fetched. C is better: first a test.
C* Write a test that's red = Good choice! When it turns green, he knows that the repair works.
@place 🔴 Red first | +🔧 Repair | +🟢 Green
- First, the test is red. So it really finds the mistake.
- Then comes the repair, and the test turns green. {show 2} {show 3} {rule Red first. | Then green.}
@lesson ⚖️ | Ask small questions | You must know the answer | Look at every test when it's red
r: A test is a small question, and you know the answer.
j: And I've seen it red, so I know that it's awake.
p: The stone? Somebody wanted to buy it today. {hop thing}
- On the page, you find out what happens on a Sunday.
`);

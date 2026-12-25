LabFilm.kit("why-scenarios", `
# why-scenarios | 👵 | Twelve children? / One ran round twice
@title 👵 🧒 🏃
- Grandma counts the children at the door. Twelve! But only eleven came. {hop 3}
@scene office | Seema, finance ; Rahul, data ; Rohan, junior
Seema: Rahul, this total is too high. {sign 📊 Too high!}
Rahul: By how much? {look rahul}
Seema: By 100 payments. {sign 100 too many}
Rohan: But nobody paid twice. I checked! {shake rohan}
@time First ➕ Add 100 | +Then 💥 Crash | +Again 🔁 Same 100
- A program takes 100 payments and adds them to the total. {hot 1}
- Then it crashes, before it can say: done. {show 2} {shake 2}
- So the queue sends the same 100 once more. {show 3} {hot 3}
@bars How often each payment counts | Paid = 1 = once | +Counted = 2 = twice
- Everybody paid once. {hot 1}
- But the total counted each payment twice. {show 2} {cool 1} {hot 2}
@stall
p: Grandma writes down each name now. You're on the list? Then she doesn't count you. {table 👵📝🧒}
j: So you can run round ten times!
@decide The same 100 can come again | 🔁
- Now you. What do you do about it?
A* Remember each payment's number = Good choice! If the number is on the list, the payment isn't added again.
B Correct the total by hand = That's right for today. But the next crash will come. A is better: remember each number.
C Let the queue remove doubles = It removes what was sent twice. Here it was sent once, and delivered twice. A is better: our own list.
@map q 📨 Queue > c ⚙️ Program > l 📝 List ; c > t ➕ Total
- The number goes on the list, and the money into the total. {c>l number} {c>t +640}
- Both in one step, or none of them. {ok l} {ok t}
- Only then, the program says: done. {c>q done!}
- The price: one check more, for every payment. {hot l}
@scene office | Seema, finance ; Rahul, data
Seema: Did the program crash again last night? {sign 💥 Again?}
Rahul: Yes. And how is your total? {look rahul}
Seema: Exactly right! {sign ✅ Exactly right} {hop seema}
- It may crash when it wants. {rule The list and the total: | both, or none.}
@lesson 👵 | Every message can come twice. | Number and total, in one step | Run round as often as you like!
r: Every message can come twice. So remember its number.
j: And save the number and the total in one step.
p: And Grandma? She made ice cream for twelve anyway! {hop thing}
- On the page, 26 more things go wrong with this dashboard.
`);

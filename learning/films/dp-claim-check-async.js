LabFilm.kit("dp-claim-check-async", `
# dp-claim-check-async | 🧥 | A small ticket / for a big coat
@title 🧥 🎫
- It's snowing, and the theatre is full. But nobody has a coat on their knees. Why? {hop 2}
@scene office | Rahul, data engineer ; Kiran, on call ; Vikram, CTO
Rahul: A new supplier sent us a price catalogue. 200 megabytes. {sign 📄 200 MB}
Kiran: And three copies of our shop program are down. {alarm} {shake kiran}
Rahul: Then we cut the file, and send the pieces as messages. {alarm off} {table ✂️📄📄}
Vikram: Messages are letters. You don't post the whole warehouse! {look vikram}
@bars One file in the memory | The file = 200 = 200 MB | +While it's packed = 900 = 900+ MB
- The program takes the file in its arms. {hot 1}
- Then it makes a copy, and packs the copy. {show 2} {cool 1} {hot 2}
- And falls over. {shake 2}
@map a 🏭 Supplier > b 📨 Messages > c ⚙️ Worker ; a > +d 🗄️ Storage > c
- So the file goes somewhere else. Straight into a big storage. {show d} {a>d file}
- Only a small ticket travels as a message. {a>b ticket} {b>c ticket}
- With the ticket, the worker fetches the file. That's a claim check. {d>c file} {ok c}
@decide One big file, one small ticket | 🎫
- Now you. You have the file and the ticket. What do you do first?
A* Store the file, then send = Good choice! Whoever gets the ticket will find the file.
B Send the ticket, then store = A quick worker comes, and the hook is empty. A is better: file first.
C Both at the same moment = Sometimes the ticket wins the race. A is better: file first.
@scene desk | Mary, buying manager ; Divya, head of product
Mary: My price list needs four minutes. But the page gives up after one! {sign ⏳ 4 minutes}
Divya: Now you get a ticket at once. We call when it's ready. {sign 🎫 Your number}
Mary: So I don't have to stand here? {hop mary}
- Slow work goes the same way as a big file. {rule Send the ticket, | not the load.}
@lesson 🧥 | Store the big thing. | Give a ticket for slow work. | Leave the coat there
r: Store the big thing, and send a small ticket.
j: And for slow work, give a ticket too.
p: But keep the ticket dry. The coat looks like all the others! {hop thing}
- And the coats that nobody collects? On the page, you'll find 38 terabytes of them.
`);

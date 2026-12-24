LabFilm.kit("db-concurrency", `
# db-concurrency | ✏️ | One has the pencil, / one has the paper
@title ✏️ 🤨 📄
- She has the pencil. He has the paper. Both wait, very politely. {hop 2}
@scene home night | Kiran, on-call lead ; Vikram, on the call
- 23:58. In two minutes, the big sale starts. The chai is getting cold. {table 💻☕}
Vikram: 20,000 games consoles! It will be our best night ever.
- Three minutes after midnight, shoppers press Pay. {sign Something went wrong}
Vikram: Too many people. A queue. That will pass. {look vikram}
Kiran: A queue moves, Vikram. This one doesn't. {alarm}
@map a 🛒 Shopper 1 > x 🎮 Console ; b 🛍️ Shopper 2 > y 🕹️ Controller ; a > y ; b > x
- One order takes a console, and locks it. Others must wait. {a>x mine} {hot x}
- Another order locks a controller. {b>y mine} {hot y}
- Now each one wants what the other one holds. {a>y please} {b>x please}
- Nobody lets go. That's a deadlock. {no a} {no b} {sign Deadlock: both wait}
@stall
p: Like my boys and their homework! They sit like that until dinner. {table ✏️📄}
r: The database is quicker. It stops one of them, and says: please try again.
@scene office night | Rahul, database expert ; Kiran, on-call lead
- Half past one in the morning. {num 1,140 | deadlock reports}
Kiran: Must we read them all?
Rahul: No, we sort them. Look: nearly all are one of three kinds. {sign 📄📄📄 Three kinds}
Rahul: The biggest one: the same things, in opposite order. {rule Repair the kind, | not each single one.}
@decide One takes the console first, one the controller | 🎮
- Now you. Both orders need both things. What do you change?
A Just try again each time = Good for tonight, as a safety net. But the deadlocks go on. C is better: one order for all.
B Read without any locks = Then two people can buy the last console. C is better: one order for all.
C* All take them in one order = Good choice! The second one waits a moment, and then it goes on.
@time 00:03 ⚠️ Errors | 02:15 🔁 Try again | +Week 1 🔢 One order | +Next sale 🎮 Midnight
- Trying again helps the same night. In week 1, everybody gets the same order. {show 3} {hot 3}
- And the next big sale? Less than one deadlock an hour. No shopper sees it. {show 4} {ok 4}
@lesson ✏️ | Both hold, and both wait. | Everybody takes the same order. | First pencil, then paper
r: In a deadlock, each one holds what the other one needs.
j: So everybody takes things in the same order.
p: First the pencil, boys, then the paper. And then dinner! {hop thing}
- On the page, you open one of these reports and find out who holds what.
`);

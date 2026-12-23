LabFilm.kit("net-http-resilience", `
# net-http-resilience | 📱 | A new phone / for every call
@title 📱 📱 🗑️
- He makes one short call. Then he throws the phone away, and buys a new one. {hop 3}
@stall
r: One evening, our booking service couldn't call anybody. {sign 19:05 📵 No call goes out}
j: Was the other side broken?
r: No, only slow. But our service had no free lines left. {sign 128 lines, all taken}
p: My cousin buys a new phone for every call. Now his cupboard is full, and his purse is empty! {table 📱👛}
j: Nobody does that!
r: Our program did. For each call, it opened a new connection. {sign 🔌🔌🔌 One call, one connection}
@map a 📦 Booking > b 🔌 New line > c 🚚 Carrier
- To open a line takes time. {a>b open} {b>c hello}
- And when you close it, it stays blocked for about 60 seconds. {hot b} {num 60 | seconds until it's free}
- With many calls, no line is left. {no b}
@map a 📦 Booking > b 🔁 Shared lines > c 🚚 Carrier
- So open a few lines, and share them. This is called a pool. {hot b}
- Each call takes a free line, and gives it back. {a>b call} {b>c call}
- Thousands of calls can use the same few lines. {ok b} {rule Don't open a new line. | Use the open one again.}
@decide The carrier is very slow today | 🚚
- Now you. You share your lines. But each call takes much longer today. What do you do?
A* Set a time limit for each call = Good choice! After that, the line is free for the next one.
B Wait as long as it takes = Then all the lines are waiting, and nobody can call. A is better: a time limit.
C Call again and again = Then even more lines are taken. A is better: a time limit, and a maximum.
@compare ✅ You get | 🧾 It costs
- Calls start faster, and the lines don't run out. {left Calls start faster} {left Lines don't run out}
- But an old line can lead to an old address. So open new ones now and then. {right The address can be old} {right New lines now and then}
@lesson 📱 | Share a few open lines. | Set a time limit for each call. | One phone, many calls
r: Open a few lines, and share them.
j: And never wait without a time limit.
p: My cousin has only one phone now. But he can't find it! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);

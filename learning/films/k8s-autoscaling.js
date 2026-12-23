LabFilm.kit("k8s-autoscaling", `
# k8s-autoscaling | 🚌 | All the drivers are here, / but no bus
@title 🙋 🙋 🚌
- The street is full of people. The drivers are ready. But where's the bus? {shake 3}
@stall
r: Friday, 19:00. A sale starts, and suddenly 4,000 requests come every second. {sign 🛒 4,000 requests a second}
j: No problem! The system starts more copies of the app by itself.
r: It did. But the new copies had to wait. All machines were full. {sign New copies, no place}
p: My nephew drives a bus. On the feast day he came at once. The bus came after lunch! {table 🙋🚌}
j: So the copies are the drivers, and the machines are the buses.
@place 💪 Bigger copy | 👥 More copies | 🖥️ More machines
- There are three ways to grow. You can make each copy bigger. {hot 1}
- You can start more copies. That's quick, if there is room. {hot 2}
- Or you add machines. But that takes minutes. {hot 3} {sign ⏳ New machines need minutes}
@map a 📈 Requests > b 👥 Copies > c 🖥️ Full ; b > +d 🖥️ Free room
- So keep a little room free, before you need it. {no c} {show d}
- New copies start there at once. {a>b more} {b>d start}
- And the next machine is already on its way. {ok d} {rule Keep some room free. | Machines need minutes.}
@decide The next sale starts at 19:00 | 🛒
- Now you. This time, you know the hour. What do you do?
A Wait, it grows by itself = It does, but some minutes too late. C is better: start machines before the sale.
B Allow copies without a limit = Then they all run to one database, and it stops. C is better: start machines early.
C* Start machines before 19:00 = Good choice! They're ready when the first customers come.
@compare ✅ Free room | 🧾 It costs
- The first customers don't wait. {left A quick start} {left Nobody waits}
- But you pay for empty places. And you need a maximum, for the database. {right You pay for empty room} {right Set a maximum}
@lesson 🚌 | Copies are quick. | Machines need minutes. | One bus is always ready
r: Copies are quick, but machines need minutes.
j: So keep some room free, and start early for a sale.
p: Now one bus is always ready. My nephew sleeps in it! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);

LabFilm.kit("k8s-ingress-gateway", `
# k8s-ingress-gateway | 🌉 | Two bridges, / one river
@title 🌉 🏞️
- The old bridge must go. Do you break it first, and then build the new one? {shake 1}
@stall
r: Sarita had a date in her calendar. The old entrance router gets no more repairs. {sign 📅 No more repairs}
j: What does this router do?
r: It reads each request, and sends it to the right service.
p: Like our old bridge. Everybody uses it, and nobody repairs it now. {table 🌉🔧}
@map u 📱 Customers > o 🚪 Old router > s 🛒 Shop
- All customers come through this one entrance. {u>o hello} {o>s hello}
- Without repairs, a new hole stays open. {hot o} {sign 🕳️ New holes stay open}
- But if we close it today, nobody can shop. {no o} {cut u>o}
@map u 📱 Customers > o 🚪 Old router > s 🛒 Shop ; u > +n 🌉 New gateway > s
- So we build the new one beside it. It's called Gateway API. {show n}
- One team owns the entrance. The other teams write their own routes. {sign Entrance and routes, two owners}
- First we send a few customers over the new way. {u>n a few} {n>s hello}
- All good? Then a few more. The old way stays open. {ok n} {ok o}
@decide A few customers see errors on the new way | ⚠️
- Now you. Most customers still use the old router. What do you do?
A* Send them back first = Good choice! The old way still works. Now you can look for the fault in peace.
B Repair it while they wait = Those customers can't shop until you're ready. A is better: send them back first.
C Move everybody, to be quick = Then all customers see the errors. A is better: send them back first.
@place | 🧾 Two entrances | 📜 Certificates | ⏰ Alarm
- The price: for a time, you look after two entrances. {hot 1}
- And certificates, the identity cards of a website, have an end date. {hot 2}
- One Saturday, one had ended, and the mobile app stopped. {no 2}
- So let a robot renew them, and set an alarm. {ok 2} {ok 3}
- And close the old way only at the end. {rule Build the new way first, | close the old way last.}
@lesson 🌉 | Build the new way beside the old. | Move a few customers at a time. | Every step can go back
r: Build the new entrance beside the old one.
j: Then move a few customers at a time, and watch.
p: And nobody has to swim to my tea stall! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);

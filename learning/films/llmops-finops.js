LabFilm.kit("llmops-finops", `
# llmops-finops | 🚕 | The empty taxi / with the running meter
@title 🚕 🧾 ❓
- A taxi stands in the street all weekend. It's empty. But the meter is running. {shake 1}
@scene office | Seema, finance chief ; Suresh, operations lead ; Nikhil, AI engineer
Seema: Is this bill real? 120 thousand, since Friday evening? {table 🧾}
- Nobody answers. {look seema}
Suresh: No alarm rang. I thought it was a quiet weekend. {sign 🔕 No alarm all weekend}
Nikhil: Nobody was working. The office was empty.
Seema: Then who spent all this? {look seema}
@bars One weekend, in thousands | Customers = 11 = 11 | +A script = 37 = 37 | +The rest = 21 = 21 | +Our repeats = 51 = 51
- Real customers cost 11 thousand. That's a normal weekend. {hot 1}
- A strange script asked us 41,000 questions. Nobody stopped it. {show 2} {show 3}
- But the biggest part was our own machine. It asked the same thing, again and again. {show 4} {hot 4}
@map a 🤖 Agent > b 📚 Library > c 🔌 Link > d 🧠 Model
- The model was slow. So three helpers each said: I'll ask again! {a>b again} {b>c again}
- One dispute became 36 calls. And every call costs. {c>d again} {num 36 | calls for one dispute}
@stall
p: I once sent three boys for one taxi. Three taxis came! {table 🚕🚕🚕}
j: So next time, you send only one boy!
p: Yes. And I tell him when to stop. {sign ✋ One boy, and a limit}
@decide The model is slow again | 🐌
- Now you. Who may ask a second time?
A All three, to be safe = Then the calls multiply, and the bill too. C is better: one helper, with a limit.
B Nobody, never = Then one small problem breaks the answer. C is better: one helper, with a limit.
C* One helper, with a limit = Good choice! It waits, it asks again, and then it stops.
@scene control night | Suresh, operations lead ; Seema, finance chief
- Another Friday night. {alarm}
Suresh: One small customer asks too much. The limit holds. The others don't notice. {alarm off} {sign 🔔 After 5 minutes}
Seema: And if it's a false alarm? {look seema}
Suresh: Then I lose some sleep. It's cheaper. {rule A limit stops the meter. | An alarm wakes a person.}
@lesson 🚕 | One helper asks again, not three. | A limit for everybody. | Watch the empty taxi
r: One helper may ask again, not three.
j: And everybody gets a limit, also at night.
p: I walk home now. My legs have no meter! {hop thing}
- On the page, you calculate what one solved problem really costs.
`);

LabFilm.kit("hc-devices", `
# hc-devices | 🎳 | My slow ball, / my sister's points
@title 🎳 🎂
- Birthday party! The boy's slow ball hits all the pins. But now his sister stands there, and gets the points! {shake 1}
@scene home | Shyam, patient
- Shyam had a blood pressure device at home. Now it's back at the hospital.
Shyam: Oh, the phone for the device! It's still in my drawer. {table 📱}
- It still has three old values. And now it sends them. {sign 📱 3 old values}
@map a 📱 Old phone > b 📥 Platform > c 📁 Asha
- The platform asks only one thing: who has the device now? {a>b 3 values} {hot b}
- Asha! It's the wrong person. But there's no error and no red light. {b>c Shyam's} {no c} {sign Wrong person, no error}
@scene desk | Emma, head nurse ; Asha, patient
Emma: Asha, three new values came from you. {sign 3 new values}
Asha: From me? I didn't measure today.
Emma: Then whose numbers are in your record? {look emma}
@stall
j: But the device is Asha's now. So the values are, too!
p: Somebody forgot a hat on my bench. Does it belong to the next guest? {table 🎩🪑}
@time Before 📏 Measured | +Day 1 📦 Given back | +Day 3 👩 Asha has it | +Today 📥 Arrived
- Shyam measured first. Then the device went back. {show 2}
- Two days later, Asha got it. And only now, the old values arrive. {show 3 4} {shake 4}
- So keep both times. The moment of measuring says whose it is. {4>1 Shyam's!} {ok 1}
- That's one small change in the question. {rule Don't ask: who has it now? | Ask: who had it then?}
@decide Measured on the shelf? | 📦
- Now you. One value has a time when nobody had the device. What do you do with it?
A Give it to Asha = Asha had no device on that day. B is better: a person looks first.
B* Put it on a check list = Good choice! A person looks at it. That takes time, but nobody guesses.
C Delete it = Maybe only the clock was wrong. B is better: a person looks first.
@lesson 🎳 | Store when it was measured. | Store who had the device then. | Slow, but it was my ball!
r: Store when a value was measured, not only when it arrived.
j: And store who had the device then.
p: Dear sister, the ball was slow. But it was my ball! {hop thing}
- On the page, the clock of a device is six hours wrong. Whose value is it now?
`);

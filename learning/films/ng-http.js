LabFilm.kit("ng-http", `
# ng-http | 🧅 | Everybody / buys onions
@title 🧅 🧅 🧅
- The onions are finished. In the evening, there are onions everywhere. {hop 1 2 3}
@stall
r: Monday morning, just after nine. Suddenly many users were logged out. {sign 🔒 Logged out}
j: Was their sign-in too old?
r: Yes. A sign-in pass, called a token, works only for a short time. {sign Token: a short pass}
j: Then every request should get a new one!
p: Our onions were finished. My wife bought some, my son too, and so did I. Now we cry until summer! {table 🧅🧅🧅}
@place 📨 Request | 📨 Request | 📨 Request | 🔑 New passes
- The pass gets old, and many requests fail at the same moment. {no 1 2 3}
- Now each one runs for a new pass. They get in each other's way. {1>4 new pass!} {2>4 new pass!} {3>4 new pass!}
@map a 📨 Requests > b 🚧 Checkpoint > c 🔑 New pass ; b > +d 🗄️ Server
- So all requests go through one checkpoint. Angular calls it an interceptor. {a>b all} {sign Interceptor: one checkpoint}
- Only one goes for the new pass. The others wait a moment. {b>c only one} {hot b}
- Then they all go on, with the same new pass. {show d} {b>d all} {ok d}
@decide Weak network on the train | 🚆
- Now you. On the train, some calls get lost. Which ones may the app send again by itself?
A All of them = Then a refund could be paid twice. B is better: only what's safe to repeat.
B* Only the safe ones = Good choice! Reading a page twice hurts nobody. Paying twice does.
C None of them = Then every short break shows an error. B is better: repeat what's safe.
@compare 🚧 One checkpoint | 🧾 It costs
- Sign-in, errors and repeats are all in one place. {left One place for all} {left One new pass}
- But the order of the steps matters. And what if the new pass doesn't come? {right The order matters} {right Plan for failure}
- At home and in the app, it's the same. {rule One goes for the new pass, | the others wait.}
@lesson 🧅 | One checkpoint for all. | One goes, the others wait. | Who buys onions?
r: One checkpoint for all requests.
j: One goes for the pass, and the others wait.
p: And now we have a list at home. Today everybody forgot the salt! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);

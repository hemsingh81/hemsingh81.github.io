LabFilm.kit("net-testing", `
# net-testing | 🧸 | I asked my teddy bear. / He said yes
@title 🧸 💍
- Will you marry me? The teddy bear says yes. But will she? {hop 2}
@stall
r: A small change went live. 2,000 tests had said: all good. {sign ✅ 2,000 tests are green}
r: The next morning, 1,870 delivery times had too many parcels. {sign ❌ 1,870 are too full}
j: But 2,000 tests can't be wrong!
r: They asked a mock. That's a fake database, and we write its answers ourselves.
p: My nephew practised with his teddy bear. It always said yes. Then he asked the girl! {table 🧸💍}
@compare 🧸 Fake database | 🗄️ Real database
- The fake says what you believe. It thought that small and capital letters are different. {left Says what you believe} {left ab is not AB}
- The real one said: they're the same. {right Says what is true} {right ab is AB}
- The fake was as wrong as we were. So the test was green. {sign Same mistake, green test}
@map a 🧪 Test > b 📦 Booking > c 🗄️ Real one ; d 🧪 Test 2 > b
- Better: start a real database, only for the test. Afterwards, throw it away. {a>b book} {b>c save}
- And let two requests come at the same moment. One place, two customers! {a>b me!} {d>b me!}
- That's how it is in real life. {ok c} {rule Does the database decide it? | Then ask a real one.}
@decide You wrote a new test, and it's green | 🧪
- Now you. The test should find a mistake. How do you know that it can?
A It's green, so it's good = Maybe it's always green, like the teddy bear. C is better: try it on the wrong code.
B Write a hundred more = A hundred teddy bears also say yes. C is better: try it on the wrong code.
C* Try it on the wrong code first = Good choice! It must be red there. Then you can believe it.
@place 🧮 Rules, sums | 🗄️ Real database
- The price: real tests are slower. So test rules and sums the fast way. {hot 1}
- And keep the real database for the things that it decides. {hot 2} {sign Fast ones, and real ones}
@lesson 🧸 | A fake says what you believe. | See the test red first. | Now ask the real girl
r: A fake only tells you what you already believe.
j: So ask a real database, and see the test red first.
p: The girl said no. But the teddy bear still wants to marry him! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);

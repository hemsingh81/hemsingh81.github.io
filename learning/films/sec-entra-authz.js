LabFilm.kit("sec-entra-authz", `
# sec-entra-authz | 🛁 | A real plumber, / in the wrong bathroom
@title 🔧 🛁
- A man stands in your bathroom. He really is a plumber. But you never called one! {hop 1}
@stall
r: In our payment system, one shop could open the invoices of another shop. {sign 🧾 Not your invoices!}
r: The team added more and more roles. In the end there were 212. {sign 212 roles}
j: So we need a better login!
p: The plumber is real. But who called him to this house? {table 🔧🛁}
@map a 🧑 User > b 🛂 Login > c 🧾 Invoice
- The login says who you are. {a>b who am I?} {ok b}
- A role says what you may do. For example, read invoices. {sign Role: may read invoices}
- But is this your invoice? Neither the login nor the role can tell. {b>c this one?} {hot c}
@place 1 | 🪪 Who are you? | +🔧 Your role? | +🏠 Your house?
- So there are three questions. Who are you? {ok 1}
- What may you do? And does this record belong to you? {show 2} {show 3}
- The third one is asked for each record, right beside the data. {hot 3} {bubble 3 Who called you?}
@decide An accountant works for some shops | 🧮
- Now you. An accountant may see the invoices of some shops, until the work ends. How do you allow it?
A One new role for each shop = Soon you have hundreds, and nobody understands them. C is better: check the relationship.
B Let accountants see everything = Then they see shops they don't work for. C is better: check the relationship.
C* Check: does he work for this shop? = Good choice! When the work ends, the access ends too.
@compare 🏠 Checked | 🧾 It costs
- Each person sees only the right records, and few roles are enough. {left Only the right records} {left Few roles}
- But every request needs one more check. Build it once, and test it well. {right One more check} {right One tested place}
- Remember this. {rule Check the record, | not only the person.}
@lesson 🛁 | Who are you? What may you do? | And is this record yours? | Who called the plumber?
r: Ask who it is, and what he may do.
j: And ask each time: is this record really his?
p: Then a plumber comes only when the water does! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);

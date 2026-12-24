LabFilm.kit("sec-entra-authz", `
# sec-entra-authz | 🛁 | A real plumber, / in the wrong bathroom
@title 🔧 🛁
- A man stands in your bathroom. He really is a plumber. But you never called one! {hop 1}
@scene office | Sanjay, head of security ; Anjali, API team lead
Sanjay: Somebody opened this merchant's invoices. Who is it? {table 🧾🧾}
Anjali: The tester that we hired. The sign-in was correct. {sign ✅ The sign-in was correct}
Sanjay: Correct? From which company?
Anjali: From one that isn't our customer. {look anjali}
- The pass is real. And still, a stranger reads the invoices. {alarm}
@map a 🧑 User > b 🛂 Sign-in > c 🧾 Invoice
- The sign-in says who you are. That's all. {a>b who am I?} {ok b}
- It doesn't know whose invoice this is. {b>c mine?} {no c}
@stall
j: Then give everybody a role!
r: They did. In the end, there were 212 roles. {sign 212 roles}
p: The plumber has a role too. But who called him to this house? {table 🔧🛁}
@decide A firm works for 140 merchants | 🧮
- Now you. Accountants may see the invoices of their merchants, until the work ends. How do you allow it?
A One new role per merchant = That's 140 more, and nobody understands them. C is better: check who works for whom.
B Let them see everything = Then they see strangers' invoices too. C is better: check who works for whom.
C* Check who works for whom = Good choice! When the work ends, the access ends too.
@scene desk | Rekha, audit manager ; Anjali, API team lead
Rekha: I have a real pass, from a strange company. What do I see? {table 🪪}
Anjali: Nothing. We look at our customer list first. {sign 📋 Not on our list}
Rekha: And a real customer, who wants the neighbour's invoice?
Anjali: The screen says, not found. {sign 🧾 Not found}
- It's one more check for every invoice. {rule Check the record, | not only the person.}
@lesson 🛁 | Who are you? What may you do? | And is this record yours? | Who called the plumber?
r: Ask who it is, and what they may do.
j: Then ask for every invoice: is it yours?
p: He was a very good plumber. He was only in the wrong bathroom! {hop thing}
- On the page, a real pass goes through three checks, and is still wrong.
`);

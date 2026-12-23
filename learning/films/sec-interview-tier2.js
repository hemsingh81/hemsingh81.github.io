LabFilm.kit("sec-interview-tier2", `
# sec-interview-tier2 | 🎓 | A real school card, / the wrong school
@title 🎓 🏫
- The school card is real. But is it a card of your school? {shake 1}
@stall
r: Big shops sign in at VaultPay with their own company account. {sign 🏢 Sign in with your company}
j: Nice. So nobody needs a new password.
r: Microsoft Entra checks the person, and signs a token. That's a signed note. {sign ✍️ A signed note}
j: The signature is real. So open the door!
p: Wait. My lunch price is for the school next door. Every school has real cards! {table 🎓🍛}
@map a 🏢 A company > b 🛂 Entra > c 🚪 VaultPay
- Every company has its own space in Entra. It's called a tenant. {hot a} {sign Tenant: a company's own space}
- Entra signs for every tenant in the world. {a>b who I am} {b>c signed note}
- So the signature says: this note is real. It doesn't say: this is your customer. {hot c} {sign Real? Yes. Our customer?}
@place ✍️ Real? | +📋 On our list?
- First check: is the note real, and is it for us? {ok 1}
- Second check: is this company on our list of customers? {show 2} {hot 2}
@decide How do you know the company? | 🏢
- Now you. A signed note arrives. How do you find out which customer it is?
A* The tenant number, on our list = Good choice! The number is fixed, and only known companies come in.
B The end of the email address = Another company may write the same address. A is better: the number is fixed.
C A real signature is enough = Then every company in the world is welcome. A is better: check your list too.
@compare 📋 With a list | 🧾 It costs
- Strangers stay outside, even with a real note. {left Only known companies} {left Strangers stay outside}
- But each new customer must first be put on the list. {right Add each new customer} {right Keep the list clean}
- Real is not enough. Is it on our list? {rule Real is not enough. | Is it on our list?}
@lesson 🎓 | Check that the note is real. | Then check which company it is. | Real, and on our list
r: First check that the note is real.
j: Then check if the company is on our list.
p: Lunch for one school, please. Not for every school in the world! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);

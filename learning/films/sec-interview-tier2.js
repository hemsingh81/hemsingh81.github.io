LabFilm.kit("sec-interview-tier2", `
# sec-interview-tier2 | 🎓 | A real school card, / the wrong school
@title 🎓 🍛
- The school card is real. The photo is right. So why is there no lunch? {shake 1}
@place | ✅ It's real | +📋 It's ours
- "It's real." That's one sentence. {hot 1}
- "It's ours." That's another one. In an interview, don't mix them up! {show 2} {cool 1}
@scene control night | Vivek, identity engineer ; Sanjay, head of security
Vivek: Look at this test. A company that nobody here knows has signed in. {sign 🏢 Who is this?}
Sanjay: So its pass was false? {look sanjay}
Vivek: No. The pass is real. {sign ✅ A real pass}
Sanjay: Then whose invoices are on that screen? {alarm} {table 💻🧾}
@map a 🏢 A company > b 🛂 Entra > c 🚪 VaultPay
- Every company has its own space in Entra. It's called a tenant. {hot a} {sign Tenant: a company's space}
- Entra signs for every tenant in the world. {a>b who I am} {b>c signed pass}
- So the signature says: it's real. It can't say: it's your customer. {hot c} {cool a} {sign Real? Yes. Ours?}
@decide How do you know the company? | 🏢
- Now you. A signed pass arrives. How do you find out which customer it is?
A The end of the email address = An address can say anything. C is better: the tenant number is fixed.
B A real signature is enough = Then every company in the world may come in. C is better: check your list too.
C* The tenant number, on our list = Good choice! The number is fixed, and only known companies come in.
@scene office | Kavita, interviewer ; Neha, candidate
Kavita: Microsoft signed this pass. Do we trust it? {table 📄☕}
Neha: I trust that it's real. Then I look at our list. {sign 📋 Is it on our list?}
Kavita: And what does your list cost? {look kavita}
Neha: One new line for each customer. And somebody must do it.
- Kavita closes her notebook, and smiles. {hop kavita}
- Real is not enough. Is it ours? {rule Real is not enough. | Is it ours?}
@lesson 🎓 | First: is the pass real? | Then: is it on our list? | Real, and ours
r: First check that the pass is real. Then check whose it is.
p: Lunch for one school, please. Not for every school in the world! {hop thing}
- On the page, two more words sound alike: BOLA and BFLA.
`);

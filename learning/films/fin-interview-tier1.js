LabFilm.kit("fin-interview-tier1", `
# fin-interview-tier1 | 👛 | The neighbour's money / in my drawer
@title 👛 🗄️ 😀
- My neighbour gives me 100 rupees to keep for her. Hurray, am I richer now? {hop 3}
@stall
r: This question comes in many interviews. A customer puts 100 into her wallet. {sign 📱 Wallet: +100}
r: Is that money ours?
j: Of course! It's in our bank account now.
p: My neighbour's money is in my drawer. She wants it back on Friday! {table 👛📅}
@map a 👩 Customer > b 🏦 Our bank ; a > c 📒 We owe her
- See both sides. The money goes into our bank account. {a>b 100} {hot b}
- And at the same time, our debt to her grows. {a>c 100} {hot c}
- So we write every movement twice. This is called double entry. {sign Double entry: always two sides}
@compare 📥 We have | 📤 We owe
- On the left is what we have. That side is the debit. {left Bank: 100} {left Debit}
- On the right is what we owe. That side is the credit. {right Her wallet: 100} {right Credit}
- Debit isn't bad, and credit isn't good. They're only left and right. {sign Left = right}
@decide She adds 100 to her wallet | 👛
- Now you. How do you write it into the book?
A* On both sides, 100 each = Good choice! We have 100 more, and we owe 100 more.
B Only in the bank = Then the book forgets that it's her money. A is better: write both sides.
C As money we earned = It's hers, and she can take it back. A is better: write both sides.
@place 📥 100 | ⚖️ Equal? | 📤 100
- Both sides must always be equal. {hop 2}
- If they aren't, you know at once that something is wrong. You don't wait for an angry customer. {ok 2} {rule Write every movement twice, | and both sides must be equal.}
@lesson 👛 | A wallet is money we owe. | Two sides, always equal. | It's still her money
r: A customer's wallet is money that we owe.
j: Two sides for every movement, and they're always equal.
p: So I'm not richer. My drawer is only fuller! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);

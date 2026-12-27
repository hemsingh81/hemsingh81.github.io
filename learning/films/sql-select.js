LabFilm.kit("sql-select", `
# sql-select | 🥻 | Yes or no? / The aunt said nothing
@title 🥻 ❓
- A wedding dress is finished. And nobody tells the bride. {hop 1}
@scene desk | Kavya, customer support ; Neha, junior developer
- Friday, ten past six. Geeta's wedding is tomorrow morning. {sign ⏰ Tomorrow at nine}
Kavya: My screen says that she has collected it. In October! {shake kavya}
Neha: That was a blouse. Ask again, but for all three shops.
- Two orders come back. The dress is at Lake Road, and it's ready. {hop kavya} {sign 🥻 Ready, at Lake Road}
Kavya: Then why isn't she on tonight's list? {look kavya}
@stall
p: I asked all my guests: are you coming? My aunt said nothing. So I cooked for the others. {table 🍛🍛}
j: And did she come?
p: She sat in the first row. With a big spoon. {sign No answer isn't a no}
@map o 📄 One order > d 🚪 Doorkeeper > l 📋 The list
- In a query, the word WHERE is a doorkeeper. {hot d}
- He asks: is your date today, or earlier? Only a true answer comes in. {o>d date?} {ok l}
- But Geeta's date is empty. So he can't say true. {no o}
- She stays outside. No error, and no warning. {cut d>l}
@bars Twelve orders, two questions | All orders = 12 = 12 | Due by today = 8 = 8 | Later = 2 = 2
- Eight are due, two come later. That makes ten. {hot 1} {num 2 | orders in no answer}
@decide The list forgets orders without a date | 📋
- Now you. Tonight's list must forget nobody. What do you do?
A Fill in a far date = Then the table says something that isn't true. B is better: ask for the empty dates too.
B* Ask for empty dates too = Good choice! Two small words do it: is null. And the list says: ask the customer.
C Scroll through all orders = There are thousands, and tomorrow you start again. B is better: ask for the empty dates too.
@scene desk | Kavya, customer support ; Neha, junior developer
Kavya: Sonu is on the list now! He asked if we'd forgotten him. {table 📋👔}
Neha: We had. But not any more. {hop neha} {rule Empty isn't no. | It's: we don't know.}
@lesson 🥻 | True comes in. | False stays out. | Ask about the empty field
r: The doorkeeper lets in only what is true.
j: So I ask one more question, for everybody who said nothing.
p: And I cook one more plate. {hop thing}
- On the page, you write this list yourself, one question at a time.
`);

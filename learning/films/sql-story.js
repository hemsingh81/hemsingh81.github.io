LabFilm.kit("sql-story", `
# sql-story | 📓 | I asked my cupboard a question. / It said nothing!
@title 📓❓
- Ten pages, and ten questions. Whose are they? {hop 1}
@scene station night | Pankaj, customer support ; Neha, junior developer
- The shop is closed. Pankaj opens Neha's notebook. He expects strange signs. {table 📓}
Pankaj: Where is Geeta's wedding dress? But that's a normal question! {hop pankaj}
Neha: Of course. The SQL is on the back. {sign Page 1 of 10}
Pankaj: And I thought you were talking to the computer all day!
Neha: First I talk to you. Then to the computer.
@map q 🙋 Question > s 📝 SQL > a 📋 Answer
- First, somebody asks something. Then you write it down for the database. {hot q} {q>s write}
- And the database answers exactly what you wrote. Not what you meant. {hot a} {s>a run}
@stall
p: Yesterday, somebody ordered a tea from me without sugar. {table 🫖}
r: And?
p: I gave him one without sugar. He wanted it without milk!
r: So you gave the right answer to the wrong question.
p: And he drank it, and said nothing. That's the worst part!
@decide A list comes back, without any error. Is it right? | 📋
- Now you. What do you do first?
A Send it at once, because there's no error = No error only means that your sentence was understood. B is better: compare it with something that you know.
B* Compare it with one thing that I know already = Good choice! If Geeta must be on the list, look for Geeta.
C Run the same query once more = Then you get the same mistake twice. B is better: compare it with something that you know.
@map o ❓ Ask > c ✏️ Change > d 📐 Design
- Five chapters teach you to ask. One teaches you to change data, without doing harm. {hot o} {o>c then}
- And in the last four, you build your own tables. {hot d} {c>d then}
@scene station night | Pankaj, customer support ; Neha, junior developer
Pankaj: And if my question isn't in here? {look pankaj}
Neha: Then take page eleven. {hop neha} {rule First the question. | Then the SQL.}
@lesson 📓 | Say the question aloud | Know one thing before you look | Ask a person before you act
r: And what did you ask your cupboard?
j: Where my second sock is!
p: That one needs a join!
- On the page, you find the map, and your first query.
`);

LabFilm.kit("db-indexing", `
# db-indexing | 📖 | The cookbook / that only says: page 212
@title 📖 👆
- You look for a recipe. The list at the back only gives page numbers. So you turn pages all evening. {hop 2}
@stall
r: The page My orders was turning for six seconds. {sign My orders is slow}
j: Then an index is missing! That's a sorted list for finding things.
r: No, it used one. That was the surprise. {sign But it uses an index!}
p: My list says: sugar, see the shelf. So I walk, and walk. {table 📖👣}
@map q 📱 App > i 📇 Index > t 🗄️ Table
- The app wanted three orders, of one shopper. {q>i my orders?}
- But this index was sorted by status, not by shopper. {hot i} {shake i}
- So for each line, the database walked to the table to look. {cool i} {i>t who is it?}
- 500,000 walks, for three rows. {num 500,000 | walks to the table} {shake t}
@map q 📱 App > i 📇 New index ; t 🗄️ Table
- The new index is sorted by shopper, then by date. {q>i my orders?} {hot i}
- And it carries the other columns that the page shows. No more walks. {ok i}
- Before, 1.6 million page reads. After, five. {before 1.6 million} {after 5 reads}
@decide So why not an index for everything? | 📇
- Now you. The boss is happy, and asks for an index on everything. What do you say?
A Yes, reading is important = Then each new order must be written in every index, and saving gets slow. B is better: only for busy questions.
B* Only for busy questions = Good choice! Each index is a copy, and each write must update it. So choose few, and measure.
C No more indexes at all = Then the busy pages are slow again. B is better: only for busy questions.
@compare 👍 Reads | 🧾 Writes
- An index makes reading fast, if it fits the question. {left Straight to the row}
- But every write pays for it. {right One more copy to update} {rule Start from the question, | not from the table.}
@lesson 📖 | Sort it by the question. | Carry what the page shows. | Every copy costs
r: Sort the index by what you ask.
j: Let it carry what the page shows, and count the walks.
p: So write the recipe there, not only the page number! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);

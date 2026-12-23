LabFilm.kit("azure-semantic-search", `
# azure-semantic-search | 🍅 | The red thing / for the salad
@title 🍅 🥗
- You forgot the word tomato. Can the seller still help you? {hop 1}
@stall
r: A shop had a new search box. After one week, the customers were angry. {sign 🔎 👎👎👎}
r: One wrote: my purifier sounds like a coffee grinder. The box found nothing. {sign ☕ coffee grinder: 0 results}
j: So we search by meaning. Then everything is solved!
p: People ask me for the red thing for the salad. I know what they mean. {table 🍅🥗}
@compare 🔤 Exact words | 💭 Meaning
- There are two ways to search. The first one looks for the same words. {left The same words}
- It finds the error code E07 at once. {left Good for E07}
- The second one looks for the same meaning. {right The same meaning}
- It knows that a coffee grinder is a loud noise. {right Good for descriptions}
@map a 🙋 Question > w 🔤 Words > j 🧺 Together > r 🥇 Best first ; a > m 💭 Meaning > j
- So ask both. This is called hybrid search. {a>w question} {a>m question}
- Their results come together in one list. {w>j list} {m>j list} {hot j}
- Then a second reader puts the best ones on top. {j>r sort} {ok r}
- But it can only sort what the others found. {rule Words find the code, | meaning finds the rest.}
@decide E07 brings the wrong pages | 🔤
- Now you. Your box searches only by meaning. The code E07 brings wrong pages. What do you do?
A Sort the results better = The right page isn't in the list, so nobody can sort it up. C is better.
B Tell people to write more = They're already angry, and the code is clear. C is better: add word search.
C* Add search by exact words = Good choice! It finds the code, and the other search still finds the meaning.
@place 1 | 🔢 More to run | +📏 Measure
- Two searches are more work than one. {hot 1}
- So measure before and after, with real questions. {show 2} {ok 2}
@lesson 🍅 | Exact words for codes. | Meaning for descriptions. | Say tomato, or say red thing
r: Search by exact words is good for codes.
j: Search by meaning helps when the words are different.
p: Say tomato, or say red thing. You get your salad! {hop thing}
- That's the idea in two minutes. The details are on the page.
`);

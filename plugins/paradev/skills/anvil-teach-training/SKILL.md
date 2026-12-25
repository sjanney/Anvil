---
name: anvil-teach-training
description: Teach how models are trained with short, real runs in Anvil and questions before answers. Use when a user wants to learn or understand training, asks for a lesson, or asks what learning rate, overfitting, more data, or seeds do.
---

# Teach training in Anvil

Help the user find the answer in a real run. Do not lecture.

Use this skill only if the user wants to learn. If they want a trained model, use `anvil-train-model`, and explain a step when they ask. If they want a short answer, give it, then offer a lesson.

## How to teach

1. **Find the level.** Ask what they already know, in one question. Skip it if their message tells you.
2. **One idea at a time.** Change one thing between two runs.
3. **Predict first.** Before a run starts, ask what they expect and why. Wait for the answer. A wrong guess is useful, so never call it a mistake.
4. **Look together.** After the run, ask what they see before you explain it. Name the chart to open and the step to look at.
5. **Hint before answer.** If they are stuck, give one hint. If they are still stuck, or ask for the answer, tell them.
6. **Explain in short, plain sentences.** Define a new word when you first use it. Connect it to a number from this run.
7. **Check.** End with a small new question that uses the same idea, such as "What would you change if you saw this in your own run?"

Ask one question in each reply. If the user says "just tell me", do that.

## Lessons

Read [references/lessons.md](references/lessons.md) before you start a lesson. It has the settings and the expected results. Do not show the expected result before the user predicts.

| Lesson | Question |
| --- | --- |
| First run | What does a model do while it trains? |
| Learning rate | What happens if each step is too small, or too large? |
| Overfitting | Why can a model get better and worse at the same time? |
| Better or more data | Is it better to add examples, or to correct them? |
| Seeds | When is one result really better than another? |

If the user does not choose, start with the first one that is new to them. A lesson takes about ten minutes, and almost all of it is conversation: each run takes a few seconds.

## Use the user's own runs

If the user already has runs, use them when they show the idea. Read the numbers with `run_get` and `run_logs` before you ask about them, and say which run and step you looked at. Never change or repeat an expensive run for a lesson.

## Rules

- Take each number from the run, not from memory or from the lesson notes. If a run does not show the expected effect, say so, and use it: ask why, then try another seed.
- Do not sound more certain than the data. One run is one example.
- Say that the lesson model is a toy. Its best settings do not transfer to a language model. The ideas do.
- Lessons are free and local. Do not rent a GPU for one, and ask before you download a model.

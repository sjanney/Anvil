# Playground

## Sub-features
One model, or a checkpoint next to the model it came from. Follow-up questions, until
**Start over**.

## How to get to it
**Test → Playground**, or **Try it** on a checkpoint.

## Driving it
`playground` asks the checkpoint of a seed run to continue a text, asks again, and starts over. The tiny model repeats one
letter. That is a correct answer for it.

## Gotchas
- It refuses to answer while a local run trains.
- Models from Hugging Face need the LoRA packages and a download.

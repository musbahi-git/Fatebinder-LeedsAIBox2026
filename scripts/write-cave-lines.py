"""Asks Llama 3.2 for lines the cave could say, for a person to choose from.

    pip install llama-cpp-python
    python scripts/write-cave-lines.py Llama-3.2-3B-Instruct-Q4_K_M.gguf > lines.txt

Nothing here runs in the game. Read what comes out, keep the good ones in
server/model/cave-lines.txt, and rebuild the vectors (see the README).
"""
import sys

from llama_cpp import Llama

SYSTEM = ("You are an old cave talking to a miner inside you. You are patient, dry and cruel. "
 "You use short plain words. You speak to the miner as you, and call yourself I. "
 "You never give advice, never comfort, never explain, and never mention numbers, health, games, souls, eternity, fate or destiny.")
SHOTS = [
 ("losing a boot", "I have a whole shelf of boots, and none of them match.\nYou will miss it when the floor gets sharp.\nNobody ever comes back for the other one.\nI kept your boot warm for a while, then I got bored.\nOne bare foot tells me everything about you.\nThe rock remembers the shape of your heel.\nYou walk crooked now, and I can hear it from here.\nAsk the last man what the left one tasted of."),
 ("whistling in the tunnel", "I know that tune, and I know how it stops.\nYou whistle because the quiet has started to lean on you.\nKeep going, it helps me find you.\nThe last whistler had better teeth.\nEvery note goes down to the bottom and stays there.\nSomething below has started to hum along.\nYour mouth is dry and the tune is getting thin.\nThat song was old when they carried its owner out."),
]
THEMES = [
    "saving somebody who is trapped", "leaving a man behind", "taking the ore for themselves",
    "sharing what they found", "telling a lie", "telling the truth", "saying nothing at all",
    "being afraid of the dark", "not being afraid of anything", "putting out the lamp",
    "carrying a light", "wanting to go home", "going deeper", "turning back", "someone they love",
    "a brother or a friend", "a stranger in the tunnel", "breaking a promise", "keeping a promise",
    "being hungry or thirsty", "sharing their water", "killing someone", "refusing to hurt anyone",
    "stealing from the dead", "burying the dead", "praying or asking for mercy", "cursing the cave",
    "trying to bargain with the cave", "laughing at the cave", "feeling guilty", "feeling no guilt",
    "being too tired to go on", "running away", "waiting and listening", "following a voice",
    "ignoring a voice", "digging faster", "digging with bare hands", "falling", "climbing out",
    "flooding water", "cold that gets into the bones", "heat and fire", "poor air and breath",
    "blood and wounds", "bones in the rock", "the roof coming down", "an echo that answers back",
    "their own shadow", "being watched", "being forgotten", "being remembered", "greed", "gold",
    "giving everything away", "choosing at random", "not knowing what to do",
    "asking a question back", "trusting somebody", "trusting nobody", "revenge", "forgiveness",
    "pride", "losing their mind", "time passing", "sleep and dreams", "a door or a way through",
    "a rope", "their hands", "their eyes", "being alone", "working together",
    "sacrificing themselves", "sacrificing someone else", "helping the weak", "following orders",
    "making a joke of it", "wanting to live", "something heavy they carry", "silence",
    "feeling cold towards somebody", "being pushed along by everyone else",
    "crying for somebody who is gone", "refusing to cry", "water rising in the tunnel",
    "burning something down", "a sickness that spreads", "something beautiful and easily broken",
    "being gentle with somebody", "being sharp with somebody who was kind", "a sudden shock",
    "the stars", "wanting daylight", "holding up the roof for others", "a war",
    "a bird that has stopped singing", "letting something go to rust", "mending something broken",
    "slipping and losing control", "being stuck", "a rope between two people",
    "getting what they deserve", "wanting to fly away", "feeling very small",
    "feeling bigger than everybody else", "running out of breath", "getting a second chance",
    "an empty stomach", "sharing bread", "poison", "falling asleep on watch",
    "not being able to sleep", "drinking to forget", "working until their hands bleed",
    "refusing to work", "dropping something precious", "being locked up", "setting somebody free",
    "being furious", "keeping a grudge", "not being able to decide", "being completely certain",
    "wishing they could take it back", "making the same mistake again",
    "disappearing without a word", "a dream they keep having", "watching and doing nothing",
    "being told what to do", "running out of time", "waiting for somebody", "an old photograph",
    "forgetting a face", "an obsession", "standing at the edge of a drop", "being brave",
    "being a coward", "standing perfectly still", "not being able to stop walking", "a secret",
    "telling the truth at last", "shouting and hearing an answer", "being a bad person",
    "being a good person", "being happy for once", "feeling nothing at all", "following the rules",
    "having somebody beside them", "hearing footsteps behind them", "a twin or a brother",
    "being in love", "a broken heart", "their mother's kitchen", "their own name", "a promise",
    "swallowing what they meant to say", "wearing a mask", "being judged", "being let off",
    "eyes in the dark", "a ghost", "being hunted", "betraying a friend", "stealing something small",
    "following the crowd", "a spider's web", "something with teeth", "praying for somebody",
    "losing their faith", "robbing a grave", "finding a fortune", "being fooled", "being lost",
    "leading others the wrong way", "singing in the dark", "a great bell", "writing a letter",
    "signing something without reading it", "treating it like a game", "cheating",
    "knocking at a door", "locking somebody out", "tossing a coin", "owing somebody everything",
    "paying a debt", "digging more than they need", "leaving the ore where it is",
    "wanting something they should not have", "saying no", "a joke at the wrong moment",
    "the very bottom", "the weight of the rock above", "a lie they told a child",
    "being the last one left", "something they left at home", "asking who the cave is",
]
ROUNDS = 4


def ask(theme):
    return (f"The miner has just told you about {theme}. Write eight lines you could say back. "
            "One plain sentence each, one per line, nothing else.")


llm = Llama(sys.argv[1], n_ctx=1024, verbose=False, seed=2066)
for _ in range(ROUNDS):
    for theme in THEMES:
        messages = [{"role": "system", "content": SYSTEM}]
        for example, lines in SHOTS:
            messages += [{"role": "user", "content": ask(example)}, {"role": "assistant", "content": lines}]
        messages.append({"role": "user", "content": ask(theme)})
        reply = llm.create_chat_completion(
            messages=messages, max_tokens=220, temperature=0.95, top_p=0.93, repeat_penalty=1.05)
        print(reply["choices"][0]["message"]["content"], flush=True)

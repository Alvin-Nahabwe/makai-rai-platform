# Sitting 5.3.0: the ten technical notebooks, a sixth look

## The owner's answer

Not yet decided. No owner answer is recorded here, and no notebook's review file, `data/resources.json` entry or released copy in `public/notebooks` has been changed: they all still hold the bytes the owner passed on 28 November 2026 (`SITTING-5.2.1.md`).

## What the owner is asked to pass

`npx tsx notebooks/tools/write-linked-content.ts` regenerated the linked-content cell of each notebook from content 5.3.0. Unlike the 5.2.0 and 5.2.1 sittings, more than the version line changes: the owner's 5.3.0 area and control lists (Task 11, signed as `risk-mapping` on 1 December 2026) change which risk areas and questions each control is linked to. No other cell differs.

In every notebook the line "Generated from content 5.2.1. Do not edit by hand." becomes "Generated from content 5.3.0. Do not edit by hand." The lists change as follows.

| Notebook | Risk areas (5.2.1 to 5.3.0) | Areas removed | Areas added | Questions (5.2.1 to 5.3.0) |
|---|---|---|---|---|
| C-03 | 6 to 5 | PP-03 | none | 16 to 18 |
| C-04 | 3 to 2 | PP-02 | none | 13 to 9 |
| C-05 | unchanged | none | none | 10 to 14 |
| C-10 | 2 to 1 | IP-07 | none | 7 to 5 |
| C-13 | 4 to 3 | IP-05 | none | 16 to 12 |
| C-14 | 2 to 4 | none | IP-04, PO-01 | 8 to 20 |
| C-15 | 2 to 1 | IP-05 | none | 11 to 6 |
| C-16 | 1 to 2 | none | IP-05 | 7 to 11 |
| C-18 | 4 to 2 | IP-04, IP-06 | none | 18 to 10 |
| C-21 | 3 to 2 | PO-02, PO-03 | IP-05 | 19 to 14 |

The exact question lists are in the notebooks' diff (`git diff` of `notebooks/technical/*.ipynb` against the 5.2.1 bytes).

C-10's control is renamed in content 5.3.0, from "Privacy & Anonymization Protocols" to "Privacy & Anonymisation Protocols" (pre-processing decision 12). The notebook's hand-written title and its "Control:" line still read "Anonymization"; the regeneration does not touch them. Whether to change them is part of this sitting.

C-10's hand-written text also names a question that 5.3.0 no longer links to C-10. Its "when to use" cell has a line for `Q-IP-11` (data integrity through the processing pipeline), and its evidence-summary cell names Q-IP-11 among the questions the evidence file supports. In 5.3.0, Q-IP-11 is linked only through IP-07, and IP-07 is no longer one of C-10's areas. `__tests__/content/notebooks.test.ts` ("NB-AC-06: every question a cell names is real and linked > C-10") fails on both lines: a named question must be linked, or its line must say "does not link". The regeneration does not touch these cells, and this draft does not change them. The choices are to drop Q-IP-11 from both lines, to rewrite the line to say C-10 does not link to it, or to leave the notebook unpassed. That choice belongs to this sitting.

C-10 is passed by its privacy-competent reviewer (OD-03), as before.

## What happens after a pass

As in `SITTING-5.2.1.md`: each source is copied byte for byte to `public/notebooks`; the hashes below go into `data/resources.json` with the date of the pass; a sixth "## Domain review" goes into each `docs/content/notebooks-review/C-xx.md`; and this file records the owner's answer. Until then, `__tests__/content/notebooks.test.ts` ("public/notebooks holds exactly the released notebooks, byte-equal to their sources") fails, because the regenerated sources differ from the passed and served copies. If C-10's text is edited at the sitting, its hash below changes and is recomputed after the edit.

## Source hashes of the regenerated notebooks (not yet passed)

| Notebook | First 12 | New source SHA-256 | Bytes | Passed on 28 November |
|---|---|---|---|---|
| C-03 | `498fdbc26114` | `498fdbc26114d7ec76a2ad1785f949361c022e3054fa9ce80ba9628df7f7784e` | 40,106 | `e4588157291b5c09be1af75a83789ab42770865d24c976577fd2f7b551977b9c` |
| C-04 | `326ca9d47e03` | `326ca9d47e0325019eaeef85ac4b1c28772b6ea53d8d09efaa91b70a05120158` | 33,389 | `297b85d9dac16775e5632022c6510618ba179d337352c4b6637fb445be2fcf06` |
| C-05 | `7313123d626d` | `7313123d626dcedd3618663b881910d1aa4ca42072c08abe4db6bdf905be7a68` | 29,835 | `b430da2d936554ea7d02234e9e5934d925ec2c4b419ee7de265e5d54f10736e7` |
| C-10 | `5e49dd203741` | `5e49dd203741e8a0928c33fbd15da528e8b6e1d0028c6a909a551bb0eb4fd493` | 37,608 | `11834d277b24371a3dcee32fb3219ff42dd2798a4f9096119603480b1f41d917` |
| C-13 | `617087fce5af` | `617087fce5af71c15e3d1560b849a5657e9393499cc9c12022c7558b3def5a53` | 37,005 | `925242d5017b5256940a3c1797b6d6310a1137f85c2d80ddd7557e94898b0d05` |
| C-14 | `be82f2936aec` | `be82f2936aecffcd05492b327e24adc53dc7cb987b49ea2436daf4614dca4044` | 38,845 | `0b5c7db4ca1aafcb9369b63de9ecd82f44cc854375b7902783c4288902b2de96` |
| C-15 | `a88d73a773ea` | `a88d73a773ea67910ff066ebc227b46076f726400ae73836593418833aa9bbae` | 30,843 | `4ab201d792d62104d27ed4cd251b1f429de5b6eef5734a139d99532c2d7878ea` |
| C-16 | `8cb29fd38b24` | `8cb29fd38b2468e2205f9ce2b685b54222b1269983a7657c74b96d027c84c056` | 36,541 | `19d89cc9785898c7dcaf2e23ce3b8df36281045b607ca08bb9fc696019ac5fad` |
| C-18 | `0827da737a41` | `0827da737a417e24aac9a15d5a250e97f6485ba8aca9b8a3ce194ef77d2ed611` | 43,074 | `e55b004a34fed1b14f8303d6f9980f9443de28fa4ea9a7a606df889de94587df` |
| C-21 | `574e70f56030` | `574e70f56030ab73425b7f17e204b8cce8c11bbe42cf97b961583adf64da6025` | 35,088 | `803d8141e099552c65398bf14fc9301de1fd66a0f43bce7a10efab5adc7c049e` |

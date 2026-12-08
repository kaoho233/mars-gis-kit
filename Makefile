REGION ?= jezero
PYTHON ?= python
.PHONY: all test
all:
	$(PYTHON) scripts/build.py --region $(REGION)
test:
	$(PYTHON) -m unittest discover -s tests -v

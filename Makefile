.PHONY: all
all: fix check test

.PHONY: install
install:
	pnpm install

.PHONY: build
build:
	pnpm -r run build

.PHONY: test
test:
	pnpm -r --parallel run test

.PHONY: watch
watch:
	pnpm -r --parallel --stream run watch

.PHONY: check
check:
	pnpm check

.PHONY: fix 
fix:
	pnpm fix

.PHONY: clean
clean:
	rm -rf dist; find . -name node_modules -exec rm -rf {} \;

.PHONY: bump-version
bump-version:
	pnpm -r --filter='@lefun/*' version $(VERSION) --no-git-tag-version

.PHONY: publish
publish: clean install build check test
	pnpm publish --access public --filter=@lefun/*

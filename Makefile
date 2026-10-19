# Misha's Number World. No Node or npm needed: macOS ships everything used here.
JSC ?= /System/Library/Frameworks/JavaScriptCore.framework/Versions/Current/Helpers/jsc
PORT ?= 8000

.PHONY: dev test build preview https-setup https backup publish-check hooks icons clean

dev:            ## Serve the project for development (also reachable from the iPad)
	python3 tools/serve.py --port $(PORT)

test:           ## Run the unit tests in JavaScriptCore (Safari's engine)
	$(JSC) -m tests/run.js

build: test     ## Test, build the offline-ready app into dist/, then re-test the built service worker
	python3 tools/build.py
	@out=$$($(JSC) -m tests/run.js 2>&1) || { echo "$$out"; exit 1; }; echo "Re-test with the new dist/sw.js: $$(echo "$$out" | tail -1)"

preview: build  ## Serve the production build
	python3 tools/serve.py --root dist --port $(PORT)

https-setup:    ## Once: create the private home-network HTTPS certificate (see docs/IPAD-OFFLINE.md)
	python3 tools/local_https.py setup

https: build    ## Serve the production build over HTTPS on the home Wi-Fi for installing on the iPad
	caffeinate -i python3 tools/local_https.py serve

backup: build   ## Build, then write a dated backup ZIP into backups/
	python3 tools/backup.py

publish-check:  ## Before pushing: test, build, and audit the publish branch + site for anything private
	@$(MAKE) build
	python3 tools/audit_publish.py --ref publish --history --dist dist

hooks:          ## Install a Git pre-push hook that blocks pushes failing the privacy audit
	cp tools/pre-push .git/hooks/pre-push && chmod +x .git/hooks/pre-push && echo "pre-push hook installed"

icons:          ## Redraw the PNG home-screen icons
	python3 tools/make_icons.py

clean:
	rm -rf dist

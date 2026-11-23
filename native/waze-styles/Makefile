# SPDX-License-Identifier: GPL-3.0-or-later
# waze-styles: node only, nothing to build.
#
#   make test        the unit tests, and the end-to-end test when cluster-render's
#                    host build and an MGU-Styles checkout are at hand
#   make test-e2e    builds cluster-render's host service first, then the end-to-end test
#
# MGU_STYLES_REPO names the MGU-Styles checkout (../../../MGU-Styles by default).

NODE ?= node
CR ?= ../cluster-render

test:
	$(NODE) test/placement_test.js
	$(NODE) test/config_test.js
	$(NODE) test/mgu_styles_test.js
	$(NODE) test/e2e_test.js

test-e2e:
	$(MAKE) -C $(CR) build/host/host_service
	$(NODE) test/e2e_test.js

.PHONY: test test-e2e

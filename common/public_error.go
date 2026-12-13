package common

import (
	"errors"

	"github.com/QuantumNous/new-api/relaykit/relayconvert/kitutil"
)

// PublicError projects an error for a response or a stored failure field.
// Call it at the presentation boundary so retry, auditing and server logging
// still receive the original error. Transport failures can carry the dialed
// address, credentials and DNS details, so they become a fixed public message.
func PublicError(err error) error {
	if err == nil {
		return nil
	}
	if kitutil.IsNetworkError(err) {
		return errors.New(kitutil.NetworkErrorMessage)
	}
	return err
}

// PublicErrorText handles a failure that a provider or an older record
// supplies as text.
func PublicErrorText(message string) string { return kitutil.PublicErrorText(message) }

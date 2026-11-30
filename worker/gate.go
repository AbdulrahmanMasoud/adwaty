package main

import (
	"context"
	"errors"
	"sync/atomic"
)

// ErrBusy means the queue is full; the caller should try again shortly.
var ErrBusy = errors.New("busy")

// Gate runs at most `slots` jobs at once and lets at most `queue` more wait.
// Anything beyond that is turned away at once instead of piling up.
type Gate struct {
	slots    chan struct{}
	limit    int32
	admitted atomic.Int32 // running + waiting
	running  atomic.Int32
}

func NewGate(slots, queue int) *Gate {
	return &Gate{slots: make(chan struct{}, slots), limit: int32(slots + queue)}
}

// Acquire waits for a slot. Call the returned func when the job is done.
func (g *Gate) Acquire(ctx context.Context) (func(), error) {
	if g.admitted.Add(1) > g.limit {
		g.admitted.Add(-1)
		return nil, ErrBusy
	}
	select {
	case g.slots <- struct{}{}:
		g.running.Add(1)
		return func() {
			g.running.Add(-1)
			<-g.slots
			g.admitted.Add(-1)
		}, nil
	case <-ctx.Done():
		g.admitted.Add(-1)
		return nil, ctx.Err()
	}
}

// Stats reports jobs running and waiting.
func (g *Gate) Stats() (running, waiting int) {
	r := int(g.running.Load())
	return r, max(0, int(g.admitted.Load())-r)
}

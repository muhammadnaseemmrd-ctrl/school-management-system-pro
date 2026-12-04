// What to send when a request fails.
//
// Most of this product's older controllers end with `catch (e) { res.status(500).json({ message:
// e.message }) }`. That turns a typo in a form into a server error: the browser shows "something
// went wrong", the person cannot tell what to fix, and the school's logs fill with 500s that are
// not outages. A 500 should mean the server is broken — not that somebody left a field empty.
//
// So failures are sorted here, in one place:
//   · a field that failed validation, or an id that is not an id, is the caller's mistake -> 400
//     with the field messages, which the UI can show as they are;
//   · a value that has to be unique and is not -> 409, so the UI can say "that already exists";
//   · anything else is still a 500 with the same message as before, unchanged.
//
// Nothing here invents a friendlier message than the model gave: a wrong guess about what the
// person meant is worse than the model's own words.

const sendFailure = (res, err) => {
  if (!err) return res.status(500).json({ message: 'Unknown error' });

  // A model rejected the document. Its own per-field messages are the most useful thing we have.
  if (err.name === 'ValidationError' && err.errors) {
    const detail = Object.values(err.errors).map((x) => (x && x.message) || String(x)).filter(Boolean);
    return res.status(400).json({ message: detail.join(', ') || 'Some of what was sent is not valid', fields: Object.keys(err.errors) });
  }

  // An id (or another typed value) could not be read as the type the field needs.
  if (err.name === 'CastError') {
    return res.status(400).json({ message: err.path ? `"${err.path}" is not valid` : 'One of the values sent is not valid' });
  }

  // Postgres and Mongo both report a broken unique index; either way the caller sent a duplicate.
  if (err.code === 11000 || err.code === '23505' || /duplicate key|already exists/i.test(err.message || '')) {
    return res.status(409).json({ message: 'That already exists' });
  }

  return res.status(500).json({ message: err.message });
};

module.exports = { sendFailure };

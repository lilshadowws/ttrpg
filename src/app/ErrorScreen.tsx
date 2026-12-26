import { isRouteErrorResponse, Link, useRouteError } from 'react-router';

export function ErrorScreen() {
  const error = useRouteError();
  const missing = isRouteErrorResponse(error) && error.status === 404;
  const detail = error instanceof Error ? error.message : '';
  return (
    <div className="grid h-full place-items-center p-8 text-center">
      <div className="max-w-md">
        <h1 className="font-display text-5xl">{missing ? 'Nothing is here' : 'Something broke'}</h1>
        <p className="mt-3 text-soft">
          {missing ? 'This page does not exist.' : 'Your saved characters and boards are safe. Go back and try again.'}
        </p>
        {!missing && detail && <p className="mt-3 rounded-control bg-sunken p-3 text-sm text-faint">{detail}</p>}
        <Link to="/" className="mt-6 inline-block rounded-control bg-accent px-4 py-2 font-semibold text-accent-ink">
          Back to the start
        </Link>
      </div>
    </div>
  );
}

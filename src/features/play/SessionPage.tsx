import { useEffect, useState } from 'react';
import { GiRoundTable } from 'react-icons/gi';
import { useParams } from 'react-router';
import { openLocalSession, useSessionValue } from '@/core/session';
import { EmptyState, LinkButton, Spinner } from '@/ui';
import { Table } from './Table';

/** Opens a table by its address. It stays open when you leave the screen, so you can look something up and come back. */
export default function SessionPage() {
  const { id = '' } = useParams();
  const openId = useSessionValue((session) => session.id);
  const [missing, setMissing] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void openLocalSession(id).then((found) => {
      if (live && !found) setMissing(id);
    });
    return () => {
      live = false;
    };
  }, [id]);

  if (openId === id) return <Table key={id} />;
  return (
    <div className="grid h-full place-items-center p-8">
      {missing === id ? (
        <EmptyState
          icon={GiRoundTable}
          title="This table is not here"
          action={
            <LinkButton to="/play" variant="primary">
              Show my tables
            </LinkButton>
          }
        >
          It was deleted, or it is saved on another device.
        </EmptyState>
      ) : (
        <Spinner label="Opening the table" />
      )}
    </div>
  );
}

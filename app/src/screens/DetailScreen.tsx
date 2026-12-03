import { useState } from 'react';
import type { Receipt } from '../data';
import { todayIso } from '../lib/dates';
import { weekDays } from '../lib/news';
import { getWeekStart } from '../lib/weekStartPref';
import { backend, type Member, type ReceiptRec } from '../services';
import { Sheet } from '../components/ui';
import { DraftArticle, NewsArticle, type DraftInput } from '../components/diary/DayArticle';
import { DiaryMasthead } from './diaryShared';
import type { Nav } from '../App';
import './DiaryScreen.css';

/*
 * 기사 글 상세 (기획서 5장, 2026-12-03), 주소 /r/:id · 고치기 /r/:id/edit
 * - 크게 보기, 반응 남기기(도장·답글), 대표화면으로 지정하기, 찜
 * - 내 기사 글만 고치기·지우기. 고치기는 쓰는 틀(DraftArticle)을 그대로 쓴다 (사진은 바꿀 때만)
 * - 기사 글은 이미지로 저장·공유하지 않는다 (기획서 6-8: 전체 백업으로 남긴다)
 */
export function DetailScreen({ receipt, rec, me, meName, partner, editing, nav, onChanged, onDeleted }: {
  receipt: Receipt;
  rec: ReceiptRec;
  me: string;
  meName: string;
  partner?: Member;
  editing: boolean;
  nav: Nav;
  onChanged: () => Promise<void>;
  onDeleted: () => Promise<void>;
}) {
  const mine = receipt.authorId === me;
  const thisWeek = new Set(weekDays(todayIso(), getWeekStart()));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteErr, setDeleteErr] = useState(false);
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState<false | 'error'>(false);
  const back = () => (window.history.length > 1 ? window.history.back() : nav({ name: 'diaryDay', date: receipt.date }));

  const save = async (input: DraftInput) => {
    setSending(true);
    setFailed(false);
    try {
      await backend.updateReceipt(receipt.id, {
        date: rec.date, dateSource: rec.dateSource, memo: input.memo, place: rec.place, mood: rec.mood,
        body: input.body, fiveW: input.fiveW ?? rec.fiveW, photo: input.photo,
      });
      await onChanged();
      nav({ name: 'detail', id: receipt.id }, { replace: true });
    } catch {
      setFailed('error');
    } finally {
      setSending(false);
    }
  };
  const remove = async () => {
    setDeleting(true);
    setDeleteErr(false);
    try {
      await backend.deleteReceipt(receipt.id);
      await onDeleted();
    } catch {
      setDeleteErr(true);
      setDeleting(false);
    }
  };

  return (
    <div className="diary ddetail">
      <DiaryMasthead
        title="Article"
        sub="기사 글"
        meta={
          <>
            <button type="button" className="dmast__back" onClick={back}>‹ 뒤로</button>
            <button type="button" className="dmast__back" onClick={() => nav({ name: 'diaryDay', date: receipt.date })}>일기면 보기 ›</button>
          </>
        }
      />
      <div className="ddetail__scroll">
        {editing && mine ? (
          <DraftArticle
            iso={receipt.date}
            roomId=""
            me={me}
            author={meName}
            dplus={receipt.dplus}
            partnerName={partner?.nickname}
            canPublish
            sending={sending}
            failed={failed}
            onPublish={save}
            onClose={() => nav({ name: 'detail', id: receipt.id }, { replace: true })}
            editing={{ no: receipt.no, memo: receipt.memo, body: receipt.body, fiveW: receipt.fiveW, photoSrc: receipt.photo.src }}
          />
        ) : (
          <>
            <NewsArticle r={receipt} me={me} partner={partner} canPick={thisWeek.has(receipt.date)} onChanged={onChanged} big />
            {mine && (
              <div className="ddetail__own">
                <button type="button" className="art__textbtn" onClick={() => nav({ name: 'edit', id: receipt.id })}>고치기</button>
                <button type="button" className="art__textbtn ddetail__danger" onClick={() => setConfirmDelete(true)}>지우기</button>
              </div>
            )}
          </>
        )}
      </div>

      {confirmDelete && (
        <Sheet title="이 기사 글을 지울까요?" onClose={() => setConfirmDelete(false)}>
          <p className="ddetail__note">사진과 반응도 함께 지워지고 되돌릴 수 없어요.</p>
          <button type="button" className="news-primary" onClick={() => setConfirmDelete(false)}>그대로 두기</button>
          {deleteErr && <p className="art__err" role="alert">지우지 못했어요. 다시 시도해 주세요.</p>}
          <button type="button" className="art__textbtn ddetail__danger" disabled={deleting} aria-busy={deleting} onClick={remove}>
            {deleting ? '지우는 중…' : '지우기'}
          </button>
        </Sheet>
      )}
    </div>
  );
}

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { ServerCardRow } from '@mahjong-web/shared';
import { resolveSkillCardDisplay } from '../battle/skillCardTemplate.js';
import { mergeCardFullDescriptions } from '../config/configLoader.js';
import {
  GLOSSARY_ENTRIES,
  lookupGlossaryTerm,
  tokenizeGlossaryText,
} from './glossary.js';
import { STATUS_CODEX_LIST } from './rulesCodex.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.resolve(__dirname, '../../public');

const FORBIDDEN_PATTERN =
  /川麻|贵麻|贵州|闽麻|福建|日麻|日本|捉鸡|StateSync|FrameStack|Projector|cards\.csv|SQLite|protobuf|\.proto|C\+\+/i;

describe('glossary dictionary and tokenizer', () => {
  it('resolves aliases accurately including 荣胡 -> 荣和 and AP -> 雀灵', () => {
    const ron = lookupGlossaryTerm('荣胡');
    assert.ok(ron);
    assert.equal(ron.term, '荣和');
    assert.equal(lookupGlossaryTerm('点炮')?.term, '点炮');
    assert.equal(lookupGlossaryTerm('放炮')?.term, '点炮');

    const ap = lookupGlossaryTerm('AP');
    assert.ok(ap);
    assert.equal(ap.term, '雀灵');

    assert.equal(lookupGlossaryTerm('门清')?.term, '门前清');
    assert.equal(lookupGlossaryTerm('副露')?.term, '副露');
    assert.equal(lookupGlossaryTerm('鸣牌')?.term, '鸣牌');
    assert.equal(lookupGlossaryTerm('流局')?.term, '荒牌');
    assert.equal(lookupGlossaryTerm('技能卡')?.term, '雀卡');
    assert.equal(lookupGlossaryTerm('血战')?.term, '血战到底');
    assert.equal(lookupGlossaryTerm('暗置')?.term, '暗置触发');
    assert.equal(lookupGlossaryTerm('抢杠')?.term, '抢杠');
    assert.equal(lookupGlossaryTerm('枪杠')?.term, '抢杠');
    assert.equal(lookupGlossaryTerm('场风')?.term, '圈风');
    assert.equal(lookupGlossaryTerm('自风')?.term, '门风');
    assert.equal(lookupGlossaryTerm('大明杠')?.term, '明杠');
    assert.equal(lookupGlossaryTerm('小明杠')?.term, '加杠');
    assert.equal(lookupGlossaryTerm('碰碰和')?.term, '对对和');
    assert.equal(lookupGlossaryTerm('七小对')?.term, '七对子');
    assert.equal(lookupGlossaryTerm('断幺九')?.term, '断幺');
    assert.equal(lookupGlossaryTerm('【吃】')?.term, '吃牌');
    assert.equal(lookupGlossaryTerm('【碰】')?.term, '碰牌');
    assert.equal(lookupGlossaryTerm('【杠】')?.term, '杠牌');
    assert.equal(lookupGlossaryTerm('【金】')?.term, '「金」');
    assert.equal(lookupGlossaryTerm('吃'), null);
    assert.equal(lookupGlossaryTerm('金'), null);
  });

  it('matches longest terms first without splitting compound terms', () => {
    const tokens = tokenizeGlossaryText('门前清自摸与双倍役满还有暗置触发以及效果摸切和血战到底');
    const matched = tokens.filter((t) => t.entry).map((t) => t.text);
    assert.deepEqual(matched, ['门前清自摸', '双倍役满', '暗置触发', '效果摸切', '血战到底']);

    const yakumanTokens = tokenizeGlossaryText('国士无双十三面、纯正九莲宝灯、四暗刻单骑');
    assert.deepEqual(
      yakumanTokens.filter((t) => t.entry).map((t) => t.text),
      ['国士无双十三面', '纯正九莲宝灯', '四暗刻单骑'],
    );
  });

  it('matches bracketed single-char terms without false positives inside ordinary words', () => {
    const safeText = '这碗面真好吃，金额不小，碰巧遇到他，但是【吃】、【碰】、【杠】和【金】「金」需要识别';
    const tokens = tokenizeGlossaryText(safeText);
    assert.equal(tokens.map((t) => t.text).join(''), safeText);
    assert.deepEqual(
      tokens.filter((t) => t.entry).map((t) => t.text),
      ['【吃】', '【碰】', '【杠】', '【金】', '「金」'],
    );
  });

  it('enforces ASCII word boundaries for AP', () => {
    const text = 'APPLE and map and CAP and APs stay plain, while 1AP and 消耗 2 AP work';
    const tokens = tokenizeGlossaryText(text);
    assert.equal(tokens.map((t) => t.text).join(''), text);
    const matched = tokens.filter((t) => t.entry).map((t) => t.text);
    assert.deepEqual(matched, ['AP', 'AP']);
    assert.ok(tokens.filter((t) => t.entry).every((t) => t.entry?.term === '雀灵'));
  });

  it('supports excludeTerms to skip the entry own heading', () => {
    const text = '禁锢会跳过下一次摸切，但仍可发动雀卡';
    const tokens = tokenizeGlossaryText(text, { excludeTerms: ['禁锢'] });
    assert.deepEqual(
      tokens.filter((t) => t.entry).map((t) => t.text),
      ['摸切', '雀卡'],
    );

    const aliasExcluded = tokenizeGlossaryText('门清状态也可触发立直', {
      excludeTerms: ['门前清'],
    });
    assert.deepEqual(
      aliasExcluded.filter((t) => t.entry).map((t) => t.text),
      ['立直'],
    );
  });

  it('covers every status name in STATUS_CODEX_LIST', () => {
    for (const st of STATUS_CODEX_LIST) {
      const entry = lookupGlossaryTerm(st.name);
      assert.ok(entry, `Missing glossary entry for status: ${st.name}`);
    }
  });

  it('contains zero regional mahjong terms or dev jargon and no redundant purge copy', () => {
    for (const entry of GLOSSARY_ENTRIES) {
      const all = [entry.term, ...(entry.aliases ?? []), entry.brief, entry.detail ?? ''];
      for (const text of all) {
        assert.doesNotMatch(text, FORBIDDEN_PATTERN, `Forbidden term in glossary ${entry.id}: ${text}`);
        assert.doesNotMatch(text, /不吃压力/, `Redundant purge copy in glossary ${entry.id}: ${text}`);
      }
    }
  });

  it('matches all expected gameplay and condition terms across all 20 skill cards', () => {
    const serverCards = JSON.parse(
      fs.readFileSync(path.join(PUBLIC_DIR, 'config/ServerCards.json'), 'utf-8'),
    ) as ServerCardRow[];
    const skillRows = JSON.parse(
      fs.readFileSync(path.join(PUBLIC_DIR, 'config/Skill.json'), 'utf-8'),
    ) as Array<{ m_Id: number; m_EffectDesc?: string }>;

    const merged = mergeCardFullDescriptions(serverCards, skillRows);
    assert.equal(merged.length, 20);

    const expectedTermsByCardId: Record<number, string[]> = {
      1: ['效果摸切', '牌山'],
      2: ['手牌', '牌山'],
      3: ['手牌', '牌山', '同名牌', '雀灵'],
      4: ['牌种', '非安全牌', '牌山', '手牌', '雀灵'],
      5: ['手牌'],
      6: ['禁锢', '摸切'],
      7: ['鸣牌'],
      8: ['安全牌', '手牌'],
      9: ['负面状态'],
      10: ['非安全牌'],
      11: [],
      12: ['点炮', '荣和'],
      13: ['花色', '摸牌', '牌山'],
      14: ['花色', '弃牌区', '摸切'],
      15: ['弃牌区', '手牌'],
      16: ['金身'],
      17: ['花色', '弃牌区', '生命值'],
      18: ['弃牌区', '同名牌', '生命值'],
      19: ['鸣牌', '生命值'],
      20: ['金身'],
    };

    for (const card of merged) {
      const display = resolveSkillCardDisplay(card);
      const combined = [display.effectText, display.conditionTag ?? ''].filter(Boolean).join(' ');
      const tokens = tokenizeGlossaryText(combined);
      assert.equal(tokens.map((t) => t.text).join(''), combined);
      const matchedCanonical = new Set(tokens.filter((t) => t.entry).map((t) => t.entry!.term));
      for (const expected of expectedTermsByCardId[card.id] ?? []) {
        assert.ok(
          matchedCanonical.has(expected),
          `Card #${card.id} (${card.name}) missing glossary term "${expected}" in "${combined}" (got: ${Array.from(matchedCanonical).join(', ')})`,
        );
      }
    }
  });

  it('matches hero skill terms in CharacterSkill.json and server-style curly-quote descriptions', () => {
    const heroSkills = JSON.parse(
      fs.readFileSync(path.join(PUBLIC_DIR, 'config/CharacterSkill.json'), 'utf-8'),
    ) as Array<{ m_Id: number; m_Name: string; m_Description: string }>;
    assert.equal(heroSkills.length, 15);

    const expectedBySkillId: Record<number, string[]> = {
      1001: ['吃牌', '雀灵'],
      1002: ['花色', '手牌', '和牌'], // 定缺/定缺牌 excluded by excludeTerms: ['定缺']
      1003: ['杠牌', '雀灵'],
      1101: ['「金」', '手牌', '副露', '自摸', '和牌', '牌山'],
      1102: ['「金」', '雀灵', '手牌', '弃牌区'],
      1103: ['雀灵', '手牌', '「金」'],
      1201: ['幺鸡', '副露'],
      1202: ['和牌', '雀灵', '「鸡」'],
      1203: ['摸牌', '「鸡」', '幺鸡', '雀灵', '和牌'],
      1301: ['荣和', '弃牌区', '同名牌'],
      1302: ['和牌', '副露'],
      1303: ['听牌', '副露', '生命值', '手牌', '手牌锁定', '和牌'],
      1401: ['副露', '雀灵'],
      1402: ['和牌', '番数'],
      1403: ['雀灵', '手牌', '弃牌区', '鸣牌'],
    };

    for (const sk of heroSkills) {
      const tokens = tokenizeGlossaryText(sk.m_Description, { excludeTerms: [sk.m_Name] });
      assert.equal(tokens.map((t) => t.text).join(''), sk.m_Description);
      const matchedCanonical = new Set(tokens.filter((t) => t.entry).map((t) => t.entry!.term));
      for (const expected of expectedBySkillId[sk.m_Id] ?? []) {
        assert.ok(
          matchedCanonical.has(expected),
          `HeroSkill #${sk.m_Id} (${sk.m_Name}) missing "${expected}" in "${sk.m_Description}" (got: ${Array.from(matchedCanonical).join(', ')})`,
        );
      }
    }

    // Without excludeTerms, 1002 (定缺) and 1303 (立直) also match their own canonical terms
    const dingque = heroSkills.find((s) => s.m_Id === 1002)!;
    assert.ok(
      tokenizeGlossaryText(dingque.m_Description).some((t) => t.entry?.term === '定缺'),
      'Expected 定缺牌 -> 定缺 without excludeTerms',
    );
    const lizhi = heroSkills.find((s) => s.m_Id === 1303)!;
    assert.ok(
      tokenizeGlossaryText(lizhi.m_Description).some((t) => t.entry?.term === '立直'),
      'Expected 立直 without excludeTerms',
    );

    // Server-style phrasing check (curly quotes, 副露区, 弃牌堆, 锁定状态, HP>6, 伤害豁免)
    const serverSample =
      '每局初始确定“金”与“鸡”，副露区中有“金”只能自摸；对手弃牌堆有同名牌时伤害豁免；HP>6可进入锁定状态，付6点HP。';
    const serverTokens = tokenizeGlossaryText(serverSample);
    assert.equal(serverTokens.map((t) => t.text).join(''), serverSample);
    const serverMatched = serverTokens.filter((t) => t.entry).map((t) => `${t.text}->${t.entry!.term}`);
    assert.deepEqual(serverMatched, [
      '“金”->「金」',
      '“鸡”->「鸡」',
      '副露区->副露',
      '“金”->「金」',
      '自摸->自摸',
      '弃牌堆->弃牌区',
      '同名牌->同名牌',
      '伤害豁免->金身',
      'HP->生命值',
      '锁定状态->手牌锁定',
      'HP->生命值',
    ]);
  });

  it('enforces ASCII word boundaries for HP and longest-match precedence for compound terms', () => {
    const hpText = 'HTTP and PHP stay plain, while 6点HP, HP>6 and 75 HP work';
    const hpTokens = tokenizeGlossaryText(hpText);
    assert.equal(hpTokens.map((t) => t.text).join(''), hpText);
    const hpMatched = hpTokens.filter((t) => t.entry);
    assert.deepEqual(
      hpMatched.map((t) => t.text),
      ['HP', 'HP', 'HP'],
    );
    assert.ok(hpMatched.every((t) => t.entry?.term === '生命值'));

    const compoundText = '查看非安全手牌、解除手牌锁定与锁定手牌、观察副露区和定缺牌';
    const compoundTokens = tokenizeGlossaryText(compoundText);
    assert.deepEqual(
      compoundTokens.filter((t) => t.entry).map((t) => `${t.text}->${t.entry!.term}`),
      [
        '非安全手牌->非安全牌',
        '手牌锁定->手牌锁定',
        '锁定手牌->手牌锁定',
        '副露区->副露',
        '定缺牌->定缺',
      ],
    );
  });
});

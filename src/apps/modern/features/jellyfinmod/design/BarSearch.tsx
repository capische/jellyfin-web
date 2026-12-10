import React, { type KeyboardEvent as ReactKeyboardEvent, useContext, useEffect, useRef, useState, type FC } from 'react';
import { useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router-dom';

import focusManager from 'components/focusManager';
import globalize from 'lib/globalize';
import { getKeyName } from 'scripts/keyboardNavigation';

import { Icon } from './Icon';
import { DesignContext } from './Root';

import { isBackKey } from '../shell/dpadModals';
import { hasRememberedTvGridFocus } from '../hooks/useTvGridFocus';

/** The TV's arrows in the field: the caret moves inside the words, and at their edge the D-pad goes on; Down goes to the results, or on to the page. */
const tvFieldKey = (event: ReactKeyboardEvent<HTMLInputElement>, key: string) => {
    const field = event.currentTarget;
    const done = (move: () => void) => {
        event.preventDefault();
        event.stopPropagation();
        move();
    };
    if (key === 'ArrowDown') {
        const first = document.querySelector<HTMLElement>('#searchPage .card, #searchPage .cell.focusable')
            || document.querySelector<HTMLElement>('#searchPage .alpha button');
        if (first) done(() => focusManager.focus(first));
    } else if (key === 'ArrowLeft' && field.selectionStart === 0) {
        done(() => focusManager.moveLeft(field));
    } else if (key === 'ArrowRight' && field.selectionEnd === field.value.length) {
        done(() => focusManager.moveRight(field));
    }
};

/** One URL-backed field. Navigating on the first character keeps the same mounted input and its caret. */
const BarSearch: FC = () => {
    const tv = useContext(DesignContext) === 'tv';
    const location = useLocation();
    const navigate = useNavigate();
    const navigationType = useNavigationType();
    const [params] = useSearchParams();
    const input = useRef<HTMLInputElement>(null);
    const keyboardVisible = useRef(false);
    const typing = useRef(false);
    const wasSearch = useRef(false);
    const isSearch = location.pathname === '/search';
    const query = isSearch ? params.get('query') || '' : '';
    const [value, setValue] = useState(query);
    const [focused, setFocused] = useState(false);

    useEffect(() => setValue(query), [query, isSearch]);
    useEffect(() => {
        const keyboardState = (event: Event) => {
            keyboardVisible.current = !!(event as CustomEvent<{ visibility: boolean }>).detail?.visibility;
        };
        window.addEventListener('keyboardStateChange', keyboardState);
        return () => window.removeEventListener('keyboardStateChange', keyboardState);
    }, []);
    useEffect(() => {
        const entering = isSearch && !wasSearch.current;
        wasSearch.current = isSearch;
        if (entering && !(tv && navigationType === 'POP' && hasRememberedTvGridFocus(location.pathname + location.search))) {
            input.current?.focus();
        }
    }, [isSearch, tv, navigationType, location.pathname, location.search]);

    const openSearch = (nextValue: string) => {
        const next = new URLSearchParams();
        for (const key of ['parentId', 'topParentId', 'collectionType']) {
            const current = params.get(key);
            if (current) next.set(key === 'topParentId' ? 'parentId' : key, current);
        }
        if (nextValue) next.set('query', nextValue);
        navigate({ pathname: '/search', search: next.toString() }, { replace: isSearch });
    };

    const searchClass = 'barsearch' + (focused ? ' on' : '') + (value ? ' typed' : '');
    return <label className={searchClass}>
        <Icon name='search' />
        <input
            ref={input}
            id={isSearch ? 'searchTextInput' : 'jfmod-chromeSearchInput'}
            type='search'
            autoComplete='off'
            aria-label={globalize.translate('Search')}
            placeholder={globalize.translate('Search')}
            data-keyboard='true'
            value={value}
            onFocus={() => setFocused(true)}
            onBlur={() => {
                setFocused(false);
                // The TV's results take focus when they load; while typing, the field keeps it.
                if (tv && typing.current && isSearch) input.current?.focus();
            }}
            onChange={event => {
                typing.current = true;
                setValue(event.target.value);
                openSearch(event.target.value);
            }}
            onKeyDown={event => {
                const key = getKeyName(event.nativeEvent);
                if (key.length > 1 && key !== 'Backspace') typing.current = false;
                if (tv && isBackKey(key) && keyboardVisible.current) {
                    event.preventDefault();
                    event.stopPropagation();
                    keyboardVisible.current = false;
                    input.current?.blur();
                } else if (key === 'Enter') {
                    // A real input keeps the trusted OK gesture, so webOS can open its native keyboard.
                    if (!isSearch) openSearch(value);
                    input.current?.focus();
                } else if (tv) {
                    tvFieldKey(event, key);
                }
            }}
        />
    </label>;
};

export default BarSearch;

import { useContext, useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { ThemeContext } from "../contexts/ThemeContext";
import { getChecksByType } from "../../features/check/checkSlice";

function SavedCheckSelect({ type, onSelect }) {
  const { theme } = useContext(ThemeContext);
  const dispatch = useDispatch();

  const { checks } = useSelector((state) => state.checks);

  useEffect(() => {
    dispatch(getChecksByType(type));
  }, [dispatch, type]);

  function handleChange(e) {
    const id = Number(e.target.value);

    const selectedCheck = checks.find(
      (check) => check.id === id
    );

    onSelect(selectedCheck || null);
  }

  return (
    <select
      className={`form-select select-size ${ theme === "dark" ? "border-light text-white dark-input-bg dark-input" : "border-dark" }`}
      defaultValue=""
      onChange={handleChange}
    >
      <option 
      className="options-text"
      value="">
        Select a saved check
      </option>
      {checks.map((check) => (
        <option
            className="options-text"
            key={check.id}
            value={check.id}
        >
          {check.name}
        </option>
      ))}
    </select>
  );
}

export default SavedCheckSelect;
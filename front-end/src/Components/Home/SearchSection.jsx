
import { CalendarDays, MapPin, Search, Stethoscope } from "lucide-react";

export default function SearchSection({
  keyword,
  setKeyword,
  location,
  setLocation,
  date,
  setDate,
  specialties = [],
  locations = [],
  handleSearch,
}) {
  return (
    <section className="container" id="home-search" aria-labelledby="home-search-title">
      <div className="home-search-card card home-rise-in home-delay-2">
        <div className="card-body p-4 p-lg-5">
          <div className="d-flex flex-wrap justify-content-between align-items-end gap-2 mb-4">
            <div>
              <span className="home-eyebrow">START YOUR SEARCH</span>
              <h2 className="h4 fw-bold mt-2 mb-0" id="home-search-title">
                Find care that works for you
              </h2>
            </div>
          </div>

          <form className="doctors-search-box home-search-box" onSubmit={handleSearch}>
            {/* Doctor or Specialty */}
            <div className="search-field keyword-field">
              <Stethoscope size={19} />
              <div className="field-content">
                <input
                  id="home-specialty"
                  className="form-control"
                  value={keyword}
                  onChange={(event) => setKeyword(event.target.value)}
                  list="home-specialty-options"
                  placeholder="e.g. Cardiology"
                />
                <datalist id="home-specialty-options">
                  {specialties.map((specialty) => (
                    <option key={specialty.id} value={specialty.name} />
                  ))}
                </datalist>
              </div>
            </div>

            {/* Location */}
            <div className="search-field">
              <MapPin size={20} />
              <div className="field-content">
                <select
                  id="home-location"
                  className="form-select"
                  value={location}
                  onChange={(event) => setLocation(event.target.value)}
                >
                  <option value="">All locations</option>
                  {locations.map((city) => (
                    <option key={city} value={city}>{city}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Appointment Date */}
            <div className="search-field">
              <CalendarDays size={19} />
              <div className="field-content">
                <input
                  id="home-date"
                  className="form-control"
                  type="date"
                  value={date}
                  onChange={(event) => setDate(event.target.value)}
                />
              </div>
            </div>

            {/* Search Button */}
            <button type="submit" className="doctors-search-btn btn">
              <Search size={18} />
              <span>Search</span>
            </button>
          </form>
        </div>
      </div>
    </section>
  );
}
